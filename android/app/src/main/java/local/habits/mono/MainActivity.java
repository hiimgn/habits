package local.habits.mono;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SystemBarsPlugin.class);
        registerPlugin(HealthConnectPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        SystemBarsPlugin.applySavedTheme(
            this,
            getBridge() != null ? getBridge().getWebView() : null
        );
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            SystemBarsPlugin.applySavedTheme(
                this,
                getBridge() != null ? getBridge().getWebView() : null
            );
        }
    }
}
