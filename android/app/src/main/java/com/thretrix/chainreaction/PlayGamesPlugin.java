package com.thretrix.chainreaction;

import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.games.SnapshotsClient;
import com.google.android.gms.games.snapshot.Snapshot;
import com.google.android.gms.games.snapshot.SnapshotMetadataChange;
import com.google.android.gms.tasks.Task;
import com.google.android.gms.tasks.Tasks;
import java.nio.charset.StandardCharsets;

/**
 * Google Play Games sign-in and Saved Games (cloud save), used by js/cloudsave.js.
 * status()/signIn() -> { available, signedIn, name };  load({name}) -> { data };  save({name, data, description}).
 */
@CapacitorPlugin(name = "PlayGames")
public class PlayGamesPlugin extends Plugin {

    /** True when a real Play Games project ID is in strings.xml and this is not the ".tester" app. */
    public static boolean configured(Context c) {
        String id = c.getString(R.string.game_services_project_id).trim();
        return id.length() > 3 && !c.getPackageName().endsWith(".tester");
    }

    private void sendStatus(PluginCall call) {
        JSObject r = new JSObject();
        if (!configured(getContext())) {
            r.put("available", false);
            r.put("signedIn", false);
            call.resolve(r);
            return;
        }
        r.put("available", true);
        PlayGames.getGamesSignInClient(getActivity()).isAuthenticated().addOnCompleteListener(t -> {
            boolean ok = t.isSuccessful() && t.getResult().isAuthenticated();
            r.put("signedIn", ok);
            if (!ok) { call.resolve(r); return; }
            PlayGames.getPlayersClient(getActivity()).getCurrentPlayer().addOnCompleteListener(p -> {
                r.put("name", p.isSuccessful() && p.getResult() != null ? p.getResult().getDisplayName() : "");
                call.resolve(r);
            });
        });
    }

    @PluginMethod
    public void status(PluginCall call) {
        sendStatus(call);
    }

    @PluginMethod
    public void signIn(PluginCall call) {
        if (!configured(getContext())) { sendStatus(call); return; }
        PlayGames.getGamesSignInClient(getActivity()).signIn().addOnCompleteListener(t -> sendStatus(call));
    }

    /** Opens the saved game; if two versions conflict, keeps the server one (the game merges by itself). */
    private Task<Snapshot> open(String name) {
        SnapshotsClient client = PlayGames.getSnapshotsClient(getActivity());
        return client.open(name, true, SnapshotsClient.RESOLUTION_POLICY_MOST_RECENTLY_MODIFIED).continueWithTask(t -> {
            SnapshotsClient.DataOrConflict<Snapshot> res = t.getResult();
            if (!res.isConflict()) return Tasks.forResult(res.getData());
            SnapshotsClient.SnapshotConflict conflict = res.getConflict();
            return client.resolveConflict(conflict.getConflictId(), conflict.getSnapshot()).continueWith(t2 -> {
                SnapshotsClient.DataOrConflict<Snapshot> r2 = t2.getResult();
                if (r2.isConflict()) throw new Exception("Saved game conflict could not be resolved");
                return r2.getData();
            });
        });
    }

    @PluginMethod
    public void load(PluginCall call) {
        if (!configured(getContext())) { call.reject("not available"); return; }
        final String name = call.getString("name", "progress");
        open(name).addOnCompleteListener(t -> {
            if (!t.isSuccessful() || t.getResult() == null) {
                call.reject("load failed", t.getException());
                return;
            }
            Snapshot snap = t.getResult();
            JSObject r = new JSObject();
            try {
                byte[] bytes = snap.getSnapshotContents().readFully();
                r.put("data", bytes == null ? "" : new String(bytes, StandardCharsets.UTF_8));
            } catch (Exception e) {
                PlayGames.getSnapshotsClient(getActivity()).discardAndClose(snap);
                call.reject("read failed", e);
                return;
            }
            PlayGames.getSnapshotsClient(getActivity()).discardAndClose(snap);
            call.resolve(r);
        });
    }

    @PluginMethod
    public void save(PluginCall call) {
        if (!configured(getContext())) { call.reject("not available"); return; }
        final String name = call.getString("name", "progress");
        final String data = call.getString("data", "");
        final String desc = call.getString("description", "Game progress");
        open(name).addOnCompleteListener(t -> {
            if (!t.isSuccessful() || t.getResult() == null) {
                call.reject("save failed", t.getException());
                return;
            }
            Snapshot snap = t.getResult();
            snap.getSnapshotContents().writeBytes(data.getBytes(StandardCharsets.UTF_8));
            SnapshotMetadataChange change = new SnapshotMetadataChange.Builder().setDescription(desc).build();
            PlayGames.getSnapshotsClient(getActivity()).commitAndClose(snap, change).addOnCompleteListener(c -> {
                if (c.isSuccessful()) call.resolve(); else call.reject("commit failed", c.getException());
            });
        });
    }
}
