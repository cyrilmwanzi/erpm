package android.scace.io

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.PreferenceDataStoreFactory
import androidx.datastore.preferences.core.Preferences
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import java.io.File
import java.util.UUID

object TestDataStores {
    fun create(context: Context, name: String): Pair<DataStore<Preferences>, CoroutineScope> {
        val scope = CoroutineScope(Dispatchers.IO + SupervisorJob())
        val store = PreferenceDataStoreFactory.create(
            scope = scope,
            produceFile = {
                File(context.filesDir, "test_datastore/${name}_${UUID.randomUUID()}.preferences_pb").apply {
                    parentFile?.mkdirs()
                }
            }
        )
        return store to scope
    }
}
