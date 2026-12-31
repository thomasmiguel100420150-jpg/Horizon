package app.vessel.vm

import app.vessel.core.Firmware
import app.vessel.core.SystemImage
import java.io.File

/** Paths and settings shared by both virtual machines. */
class VmPaths(run: File, val scratch: File, val share: File, val helperKernel: File, val helperInitrd: File) {
    // Unix socket paths are limited to 107 bytes, so [run] must be short.
    val phoneQmp = File(run, "phone.qmp"); val display = File(run, "phone.vnc"); val usb = File(run, "usb")
    val helperQmp = File(run, "helper.qmp"); val control = File(run, "helper.ctl")
    val sockets get() = listOf(phoneQmp, display, usb, helperQmp, control)
}

/** Builds the two command lines. Pure, so it's covered by tests. */
object EngineArgs {
    /** Boot arguments the emulated iPhone needs; a system file can override them. */
    const val DEFAULT_BOOT_ARGS =
        "tlto_us=-1 mtxspin=-1 agm-genuine=1 agm-authentic=1 agm-trusted=1 serial=3 launchd_unsecure_cache=1 wdt=-1 -vm_compressor_wk_sw"

    private fun esc(f: File) = f.path.replace(",", ",,") // QEMU's own comma escaping
    private fun esc(s: String) = s.replace(",", ",,")

    /** With [restoreDisk], starts Apple's restore environment instead of the installed system. */
    fun phone(sys: SystemImage, p: VmPaths, ramMb: Int, cores: Int, restoreDisk: File? = null): List<String> = buildList {
        fun arg(vararg a: String) { addAll(a) }
        val sepRom = sys.optional("sep-rom"); val sepFw = sys.optional("sep-fw")
        var machine = "t8030,trustcache=${esc(sys.file(Firmware.TRUST_CACHE))},usb-conn-type=unix,usb-conn-addr=${esc(p.usb)}"
        if (restoreDisk != null) { machine += ",boot-mode=enter_recovery"; arg("-initrd", restoreDisk.path) }
        sys.optional("ticket")?.let { machine += ",ticket=${esc(it)}" }
        if (sepRom != null && sepFw != null) machine += ",sep-rom=${esc(sepRom)},sep-fw=${esc(sepFw)}"
        // One extra CPU runs the security chip when it's emulated rather than simulated.
        val cpus = cores.coerceIn(1, 6) + if (sepRom != null) 1 else 0
        arg("-M", machine, "-cpu", "max", "-accel", "tcg,thread=multi,tb-size=512", "-smp", "$cpus", "-m", "${ramMb}M")
        arg("-L", p.share.path, "-kernel", sys.file(Firmware.KERNEL).path, "-dtb", sys.file(Firmware.DEVICE_TREE).path)
        arg("-append", sys.info.bootArgs ?: DEFAULT_BOOT_ARGS)
        val root = sys.root!!
        val rootFormat = if (root.extension == "qcow2") "qcow2" else "raw"
        fun disk(name: String, file: File, format: String, ns: Int, type: Int, device: String = "nvme-ns") {
            arg("-drive", "file=${esc(file)},format=$format,if=none,id=$name,discard=unmap")
            val id = if (device == "apple-nvram") "id=nvram," else ""
            arg("-device", "$device,${id}drive=$name,bus=nvme-bus.0,nsid=$ns,nstype=$type,logical_block_size=4096,physical_block_size=4096")
        }
        disk("root", root, rootFormat, 1, 1)
        disk("firmware", sys.file("firmware"), "raw", 2, 2)
        disk("syscfg", sys.file("syscfg"), "raw", 3, 3)
        disk("ctrl_bits", sys.file("ctrl_bits"), "raw", 4, 4)
        disk("nvram_disk", sys.file("nvram"), "raw", 5, 5, "apple-nvram")
        disk("effaceable", sys.file("effaceable"), "raw", 6, 6)
        disk("panic_log", sys.file("panic_log"), "raw", 7, 8)
        if (sepRom != null) for (n in listOf("sep_nvram", "sep_ssc")) arg("-drive", "file=${esc(sys.file(n))},format=raw,if=pflash")
        // Sound travels over the display connection, so the engine needs no Android audio driver. This must be "-audio"
        // (the default backend) and not "-audiodev": the iPhone's sound chip only ever attaches to the default one.
        arg("-audio", "driver=none", "-display", "none", "-vnc", "unix:${esc(p.display)},share=force-shared")
        arg("-serial", "stdio", "-monitor", "none", "-qmp", "unix:${esc(p.phoneQmp)},server=on,wait=off")
    }

    fun helper(p: VmPaths, network: Boolean): List<String> = buildList {
        fun arg(vararg a: String) { addAll(a) }
        arg("-M", "virt", "-cpu", "cortex-a53", "-m", "384", "-nodefaults", "-display", "none", "-L", p.share.path)
        arg("-kernel", p.helperKernel.path, "-initrd", p.helperInitrd.path, "-append", "console=ttyAMA0 quiet panic=-1", "-no-reboot")
        arg("-serial", "stdio", "-qmp", "unix:${esc(p.helperQmp)},server=on,wait=off")
        arg("-netdev", "user,id=n0" + if (network) "" else ",restrict=on", "-device", "virtio-net-pci,netdev=n0,romfile=")
        arg("-drive", "file=${esc(p.scratch)},format=raw,if=none,id=scratch,discard=unmap", "-device", "virtio-blk-pci,drive=scratch,serial=scratch")
        arg("-device", "pcie-root-port,id=hp0,chassis=1", "-device", "usb-ehci,id=usb")
        arg("-device", "usb-tcp-remote,bus=usb.0,conn-type=unix,conn-addr=${esc(p.usb.path)}")
        arg("-device", "virtio-serial-pci", "-chardev", "socket,id=ctl,path=${esc(p.control)},server=on,wait=off")
        arg("-device", "virtserialport,chardev=ctl,name=vessel.control")
    }
}
