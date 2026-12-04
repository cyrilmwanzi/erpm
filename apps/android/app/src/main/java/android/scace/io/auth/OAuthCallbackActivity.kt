package android.scace.io.auth

import android.content.Intent
import android.os.Bundle
import android.scace.io.MainActivity
import androidx.activity.ComponentActivity

class OAuthCallbackActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        handleCallbackIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleCallbackIntent(intent)
    }

    private fun handleCallbackIntent(callbackIntent: Intent?) {
        val uri = callbackIntent?.data
        if (uri != null) {
            OAuthCallbackBus.emit(uri)
        }
        val mainIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            if (uri != null) {
                data = uri
            }
        }
        startActivity(mainIntent)
        finish()
    }
}
