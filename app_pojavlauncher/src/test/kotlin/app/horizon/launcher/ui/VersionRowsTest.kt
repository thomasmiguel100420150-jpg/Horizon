package app.horizon.launcher.ui

import app.horizon.launcher.engine.GameVersion
import app.horizon.launcher.engine.VersionCatalogState
import app.horizon.launcher.engine.VersionChannel
import app.horizon.launcher.ui.versions.VersionFilter
import app.horizon.launcher.ui.versions.versionRows
import com.google.common.truth.Truth.assertThat
import org.junit.Test

class VersionRowsTest {
    private val catalog = VersionCatalogState(
        status = VersionCatalogState.Status.Ready,
        versions = listOf(
            GameVersion("1.21.5-rc1", VersionChannel.Snapshot),
            GameVersion("1.21.4", VersionChannel.Release),
            GameVersion("1.20.1", VersionChannel.Release),
            GameVersion("b1.7.3", VersionChannel.OldBeta),
            GameVersion("a1.0.4", VersionChannel.OldAlpha),
        ),
        installed = setOf("1.20.1", "1.12.2-forge-14.23.5.2859", "fabric-loader-0.16.10-1.21.4", "My pack"),
    )

    private fun ids(filter: VersionFilter, query: String = "") = versionRows(catalog, filter, query).map { it.id }

    @Test
    fun `every filter shows its own versions`() {
        assertThat(ids(VersionFilter.Releases)).containsExactly("1.21.4", "1.20.1").inOrder()
        assertThat(ids(VersionFilter.Snapshots)).containsExactly("1.21.5-rc1")
        assertThat(ids(VersionFilter.Old)).containsExactly("b1.7.3", "a1.0.4").inOrder()
    }

    @Test
    fun `installed versions include the ones of mod loaders`() {
        assertThat(ids(VersionFilter.Installed))
            .containsExactly("fabric-loader-0.16.10-1.21.4", "1.12.2-forge-14.23.5.2859", "My pack", "1.20.1")
        val fabric = versionRows(catalog, VersionFilter.Installed, "").first { it.id.startsWith("fabric") }
        assertThat(fabric.title).isEqualTo("Fabric 1.21.4 (0.16.10)")
        assertThat(fabric.installed).isTrue()
    }

    @Test
    fun `a search looks at every version`() {
        assertThat(ids(VersionFilter.Old, "1.21")).containsExactly("fabric-loader-0.16.10-1.21.4", "1.21.5-rc1", "1.21.4")
        assertThat(ids(VersionFilter.Releases, "  FABRIC 1.21 ")).containsExactly("fabric-loader-0.16.10-1.21.4")
        assertThat(ids(VersionFilter.Releases, "nothing like this")).isEmpty()
    }

    @Test
    fun `the picker opens where the current version is`() {
        assertThat(VersionFilter.of("1.21.4", catalog)).isEqualTo(VersionFilter.Releases)
        assertThat(VersionFilter.of("1.21.5-rc1", catalog)).isEqualTo(VersionFilter.Snapshots)
        assertThat(VersionFilter.of("a1.0.4", catalog)).isEqualTo(VersionFilter.Old)
        assertThat(VersionFilter.of("My pack", catalog)).isEqualTo(VersionFilter.Installed)
        assertThat(VersionFilter.of("latest-release", catalog)).isEqualTo(VersionFilter.Releases)
        assertThat(VersionFilter.of(null, catalog)).isEqualTo(VersionFilter.Releases)
    }
}
