package app.vessel

import android.app.Application
import app.vessel.vm.Controller

class VesselApp : Application() {
    lateinit var controller: Controller; private set

    override fun onCreate() { super.onCreate(); controller = Controller(this) }
}
