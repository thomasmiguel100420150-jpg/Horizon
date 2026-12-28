package app.horizon.launcher.engine

import com.google.common.truth.Truth.assertThat
import org.junit.Test

class VersionsTest {
    @Test
    fun `plain versions keep their name`() {
        assertThat(VersionIds.describe("1.21.4")).isEqualTo(VersionLabel("1.21.4"))
        assertThat(VersionIds.describe("25w14craftmine")).isEqualTo(VersionLabel("25w14craftmine"))
        assertThat(VersionIds.describe("b1.7.3")).isEqualTo(VersionLabel("b1.7.3"))
    }

    @Test
    fun `the latest versions have no number`() {
        assertThat(VersionIds.describe(VersionIds.LATEST_RELEASE)).isEqualTo(VersionLabel(null))
        assertThat(VersionIds.describe(VersionIds.LATEST_SNAPSHOT)).isEqualTo(VersionLabel(null))
    }

    @Test
    fun `reads what Fabric and Quilt call their versions`() {
        assertThat(VersionIds.describe("fabric-loader-0.16.10-1.21.4"))
            .isEqualTo(VersionLabel("1.21.4", ModLoader.Fabric, "0.16.10"))
        assertThat(VersionIds.describe("quilt-loader-0.27.0-beta.1-1.21"))
            .isEqualTo(VersionLabel("1.21", ModLoader.Quilt, "0.27.0-beta.1"))
        assertThat(VersionIds.describe("fabric-loader-0.16.10-1.21.5-rc1"))
            .isEqualTo(VersionLabel("1.21.5-rc1", ModLoader.Fabric, "0.16.10"))
    }

    @Test
    fun `reads the names Forge has used over the years`() {
        assertThat(VersionIds.describe("1.20.1-forge-47.2.0"))
            .isEqualTo(VersionLabel("1.20.1", ModLoader.Forge, "47.2.0"))
        assertThat(VersionIds.describe("1.12.2-forge1.12.2-14.23.5.2859"))
            .isEqualTo(VersionLabel("1.12.2", ModLoader.Forge, "14.23.5.2859"))
        assertThat(VersionIds.describe("1.7.10-Forge10.13.4.1614-1.7.10"))
            .isEqualTo(VersionLabel("1.7.10", ModLoader.Forge, "10.13.4.1614"))
        assertThat(VersionIds.forgeGameVersion("1.20.1-47.2.0")).isEqualTo("1.20.1")
    }

    @Test
    fun `reads NeoForge and OptiFine names`() {
        assertThat(VersionIds.describe("neoforge-21.1.77"))
            .isEqualTo(VersionLabel("1.21.1", ModLoader.NeoForge, "21.1.77"))
        assertThat(VersionIds.describe("1.20.1-OptiFine_HD_U_I6"))
            .isEqualTo(VersionLabel("1.20.1", ModLoader.OptiFine, "HD U I6"))
    }

    @Test
    fun `finds the Minecraft version in a NeoForge number`() {
        assertThat(VersionIds.neoForgeGameVersion("21.0.1-beta")).isEqualTo("1.21")
        assertThat(VersionIds.neoForgeGameVersion("20.4.237")).isEqualTo("1.20.4")
        assertThat(VersionIds.neoForgeGameVersion("26.1.0.5")).isEqualTo("26.1")
        assertThat(VersionIds.neoForgeGameVersion("26.1.2.3")).isEqualTo("26.1.2")
        assertThat(VersionIds.neoForgeGameVersion("26.1.0.0-alpha.3+snapshot-2")).isEqualTo("26.1-snapshot-2")
        assertThat(VersionIds.neoForgeGameVersion("0.25w14craftmine.3")).isEqualTo("25w14craftmine")
        assertThat(VersionIds.neoForgeGameVersion("nonsense")).isNull()
    }

    @Test
    fun `newer versions come last`() {
        val shuffled = listOf("0.16.10", "0.9.9", "0.16.9", "0.17.0", "0.16.10-beta.1", "0.16.10-beta.2", "0.16.10-alpha.1")
        assertThat(shuffled.sortedWith(VersionOrder))
            .containsExactly(
                "0.9.9", "0.16.9", "0.16.10-alpha.1", "0.16.10-beta.1", "0.16.10-beta.2", "0.16.10", "0.17.0",
            ).inOrder()
        assertThat(VersionOrder.compare("1.21", "1.21.1")).isLessThan(0)
        assertThat(VersionOrder.compare("1.21.4", "1.21.4")).isEqualTo(0)
        assertThat(VersionOrder.compare("1.21.11", "26.1")).isLessThan(0)
    }

    @Test
    fun `latest means what the list says`() {
        val catalog = VersionCatalogState(latestRelease = "1.21.4")
        assertThat(catalog.resolve(VersionIds.LATEST_RELEASE)).isEqualTo("1.21.4")
        assertThat(catalog.resolve(VersionIds.LATEST_SNAPSHOT)).isNull()
        assertThat(catalog.resolve("1.8.9")).isEqualTo("1.8.9")
    }
}
