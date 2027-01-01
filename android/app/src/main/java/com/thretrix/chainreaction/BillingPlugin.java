package com.thretrix.chainreaction;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClient.BillingResponseCode;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONException;

/**
 * Google Play purchases (one-time products), used by js/billing.js.
 *   products({ids})     -> { products: [{ id, price }] }   only the ones that are live in Play Console
 *   purchases()         -> { purchases: [{ ids, token, quantity, pending, acknowledged }] }
 *   buy({id})           -> resolves when Google's payment sheet has opened
 *   consume({token})    -> coins: marks the pack as used, so it can be bought again
 *   acknowledge({token})-> no_ads: confirms the purchase (Google refunds it after 3 days otherwise)
 * Event "purchases": { code, purchases } after the payment sheet closes, or when a slow payment completes.
 */
@CapacitorPlugin(name = "PlayBilling")
public class BillingPlugin extends Plugin implements PurchasesUpdatedListener {

    private BillingClient client;
    private final Map<String, ProductDetails> details = new ConcurrentHashMap<>();

    private interface Ready { void run(BillingResult result); }

    @Override
    public void load() {
        client = BillingClient.newBuilder(getContext())
            .setListener(this)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection()
            .build();
    }

    @Override
    protected void handleOnDestroy() {
        if (client != null) client.endConnection();
    }

    /** Connects to Google Play first when needed. */
    private void whenReady(Ready next) {
        if (client.isReady()) {
            next.run(BillingResult.newBuilder().setResponseCode(BillingResponseCode.OK).build());
            return;
        }
        client.startConnection(new BillingClientStateListener() {
            private boolean answered = false;
            @Override
            public void onBillingSetupFinished(BillingResult result) {
                if (answered) return;              // a later automatic reconnect must not answer the same call twice
                answered = true;
                next.run(result);
            }
            @Override
            public void onBillingServiceDisconnected() { }
        });
    }

    private static boolean ok(BillingResult r) { return r.getResponseCode() == BillingResponseCode.OK; }
    private static void fail(PluginCall call, BillingResult r) { call.reject(r.getDebugMessage(), String.valueOf(r.getResponseCode())); }

    private static JSArray toJson(List<Purchase> list) {
        JSArray out = new JSArray();
        for (Purchase p : list) {
            if (p.getPurchaseState() == Purchase.PurchaseState.UNSPECIFIED_STATE) continue;
            JSArray ids = new JSArray();
            for (String id : p.getProducts()) ids.put(id);
            JSObject o = new JSObject();
            o.put("ids", ids);
            o.put("token", p.getPurchaseToken());
            o.put("quantity", p.getQuantity());
            o.put("pending", p.getPurchaseState() == Purchase.PurchaseState.PENDING);
            o.put("acknowledged", p.isAcknowledged());
            out.put(o);
        }
        return out;
    }

    @Override
    public void onPurchasesUpdated(BillingResult result, List<Purchase> purchases) {
        JSObject o = new JSObject();
        o.put("code", result.getResponseCode());
        o.put("purchases", toJson(purchases == null ? Collections.<Purchase>emptyList() : purchases));
        notifyListeners("purchases", o);
    }

    @PluginMethod
    public void products(PluginCall call) {
        List<QueryProductDetailsParams.Product> wanted = new ArrayList<>();
        try {
            for (Object id : call.getArray("ids", new JSArray()).toList()) {
                wanted.add(QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(String.valueOf(id)).setProductType(BillingClient.ProductType.INAPP).build());
            }
        } catch (JSONException e) { call.reject("bad ids", e); return; }
        if (wanted.isEmpty()) { call.reject("no ids"); return; }
        whenReady(c -> {
            if (!ok(c)) { fail(call, c); return; }
            client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(wanted).build(), (r, found) -> {
                if (!ok(r)) { fail(call, r); return; }
                JSArray list = new JSArray();
                for (ProductDetails d : found.getProductDetailsList()) {
                    ProductDetails.OneTimePurchaseOfferDetails offer = d.getOneTimePurchaseOfferDetails();
                    if (offer == null) continue;
                    details.put(d.getProductId(), d);
                    JSObject o = new JSObject();
                    o.put("id", d.getProductId());
                    o.put("price", offer.getFormattedPrice());
                    list.put(o);
                }
                JSObject res = new JSObject();
                res.put("products", list);
                call.resolve(res);
            });
        });
    }

    @PluginMethod
    public void purchases(PluginCall call) {
        whenReady(c -> {
            if (!ok(c)) { fail(call, c); return; }
            client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(), (r, list) -> {
                if (!ok(r)) { fail(call, r); return; }
                JSObject res = new JSObject();
                res.put("purchases", toJson(list));
                call.resolve(res);
            });
        });
    }

    @PluginMethod
    public void buy(PluginCall call) {
        ProductDetails d = details.get(call.getString("id", ""));
        ProductDetails.OneTimePurchaseOfferDetails offer = d == null ? null : d.getOneTimePurchaseOfferDetails();
        if (offer == null) { call.reject("unknown product"); return; }
        BillingFlowParams.ProductDetailsParams.Builder item = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(d);
        String offerToken = offer.getOfferToken();
        if (offerToken != null && !offerToken.isEmpty()) item.setOfferToken(offerToken);
        BillingFlowParams flow = BillingFlowParams.newBuilder()
            .setProductDetailsParamsList(Collections.singletonList(item.build())).build();
        whenReady(c -> {
            if (!ok(c)) { fail(call, c); return; }
            getActivity().runOnUiThread(() -> {
                BillingResult r = client.launchBillingFlow(getActivity(), flow);
                if (ok(r)) call.resolve(); else fail(call, r);
            });
        });
    }

    @PluginMethod
    public void consume(PluginCall call) {
        String token = call.getString("token", "");
        if (token.isEmpty()) { call.reject("no token"); return; }
        whenReady(c -> {
            if (!ok(c)) { fail(call, c); return; }
            client.consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(token).build(), (r, t) -> {
                if (ok(r)) call.resolve(); else fail(call, r);
            });
        });
    }

    @PluginMethod
    public void acknowledge(PluginCall call) {
        String token = call.getString("token", "");
        if (token.isEmpty()) { call.reject("no token"); return; }
        whenReady(c -> {
            if (!ok(c)) { fail(call, c); return; }
            client.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(token).build(), r -> {
                if (ok(r)) call.resolve(); else fail(call, r);
            });
        });
    }
}
