package es.hanziruta.app;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private View root;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        root = findViewById(android.R.id.content);

        // Android 15+ dibuja la app de borde a borde: dejamos un margen igual a la barra
        // de estado, el recorte de la cámara y la barra de navegación para que nada
        // quede debajo (p. ej. el buscador bajo la cámara frontal).
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets b = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            v.setPadding(b.left, b.top, b.right, b.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(root);
        applyBarColor("#fffdf8", false);

        // Puente para que la web cambie el color de las barras al pasar a modo oscuro.
        getBridge().getWebView().addJavascriptInterface(new Object() {
            @JavascriptInterface
            public void setBarColor(String hex, boolean dark) {
                runOnUiThread(() -> applyBarColor(hex, dark));
            }
        }, "AndroidUI");
    }

    private void applyBarColor(String hex, boolean dark) {
        try {
            root.setBackgroundColor(Color.parseColor(hex));
            WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), root);
            c.setAppearanceLightStatusBars(!dark);
            c.setAppearanceLightNavigationBars(!dark);
        } catch (Exception ignored) { }
    }
}
