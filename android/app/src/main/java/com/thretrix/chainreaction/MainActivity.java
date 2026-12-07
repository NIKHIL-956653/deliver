package com.thretrix.chainreaction;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(PlayGamesPlugin.class);   // Google Play Games sign-in + cloud save
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
