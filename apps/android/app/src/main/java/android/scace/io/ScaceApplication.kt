package android.scace.io

import android.app.Application
import android.scace.io.auth.ScaceAuthHeaderStore
import android.scace.io.telemetry.ScaceAnalytics
import android.scace.io.telemetry.ScaceTelemetry
import coil.ImageLoader
import coil.ImageLoaderFactory
import okhttp3.OkHttpClient

class ScaceApplication : Application(), ImageLoaderFactory {
    override fun onCreate() {
        super.onCreate()
        ScaceTelemetry.init(this)
        ScaceAnalytics.init(this)
    }

    override fun newImageLoader(): ImageLoader {
        val okHttpClient = OkHttpClient.Builder()
            .addInterceptor { chain ->
                val original = chain.request()
                val rawUrl = original.url.toString()
                val basePrefix = ScaceAuthHeaderStore.apiBaseUrl.trimEnd('/')
                val isScaceStorageUrl = basePrefix.isNotBlank() &&
                    rawUrl.startsWith(basePrefix) &&
                    original.url.encodedPath.startsWith("/api/v1/storage/")
                val token = ScaceAuthHeaderStore.bearerToken
                if (!isScaceStorageUrl || token.isNullOrBlank()) {
                    return@addInterceptor chain.proceed(original)
                }
                val builder = original.newBuilder()
                    .header("Authorization", "Bearer $token")
                ScaceAuthHeaderStore.organizationId?.takeIf { it.isNotBlank() }?.let { orgId ->
                    builder.header("X-Organization-Id", orgId)
                }
                ScaceAuthHeaderStore.deviceCheckInToken?.takeIf { it.isNotBlank() }?.let { checkIn ->
                    builder.header("X-Device-Checkin-Token", checkIn)
                }
                chain.proceed(builder.build())
            }
            .build()

        return ImageLoader.Builder(this)
            .okHttpClient(okHttpClient)
            .build()
    }
}
