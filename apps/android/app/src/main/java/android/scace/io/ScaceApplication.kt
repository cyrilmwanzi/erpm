package android.scace.io

import android.app.Application
import android.scace.io.telemetry.ScaceAnalytics
import android.scace.io.telemetry.ScaceTelemetry

class ScaceApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        ScaceTelemetry.init(this)
        ScaceAnalytics.init(this)
    }
}
