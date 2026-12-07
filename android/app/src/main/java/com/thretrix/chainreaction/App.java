package com.thretrix.chainreaction;

import android.app.Application;
import com.google.android.gms.games.PlayGamesSdk;

public class App extends Application {

    @Override
    public void onCreate() {
        super.onCreate();
        // Google Play Games (sign-in + cloud save). Only when a Play Games project ID is set
        // in strings.xml and this is the Play app, not the friends' test app.
        if (PlayGamesPlugin.configured(this)) PlayGamesSdk.initialize(this);
    }
}
