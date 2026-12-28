package app.horizon.launcher.engine

import app.horizon.launcher.engine.amethyst.EngineSettings
import com.google.common.truth.Truth.assertThat
import org.junit.Test

class NamesAndDatesTest {
    @Test
    fun `offline names follow the rules of Minecraft`() {
        assertThat(offlineNameProblem("River_Stone9", emptyList())).isNull()
        assertThat(offlineNameProblem("abc", emptyList())).isNull()
        assertThat(offlineNameProblem("a".repeat(16), emptyList())).isNull()
        assertThat(offlineNameProblem("", emptyList())).isEqualTo(OfflineNameProblem.TooShort)
        assertThat(offlineNameProblem("ab", emptyList())).isEqualTo(OfflineNameProblem.TooShort)
        assertThat(offlineNameProblem("a".repeat(17), emptyList())).isEqualTo(OfflineNameProblem.TooLong)
        assertThat(offlineNameProblem("river stone", emptyList())).isEqualTo(OfflineNameProblem.WrongCharacters)
        assertThat(offlineNameProblem("São", emptyList())).isEqualTo(OfflineNameProblem.WrongCharacters)
        assertThat(offlineNameProblem("riverstone", listOf("RiverStone"))).isEqualTo(OfflineNameProblem.AlreadyUsed)
    }

    @Test
    fun `folder names are safe on every file system`() {
        assertThat(folderNameFor("  My   world ")).isEqualTo("My world")
        assertThat(folderNameFor("Übung 1.21.4")).isEqualTo("Übung 1.21.4")
        assertThat(folderNameFor("a/b\\c:d*e?f\"g<h>i|j")).isEqualTo("abcdefghij")
        assertThat(folderNameFor("../../etc")).isEqualTo("etc")
        assertThat(folderNameFor("...")).isEqualTo("installation")
        assertThat(folderNameFor("🎮")).isEqualTo("installation")
        assertThat(folderNameFor("x".repeat(80))).hasLength(48)
    }

    @Test
    fun `reads the dates in Minecraft's files`() {
        val noon = 1_733_227_200_000 // 2024-12-03 12:00 UTC
        assertThat(IsoDates.parse("2024-12-03T12:00:00+00:00")).isEqualTo(noon)
        assertThat(IsoDates.parse("2024-12-03T12:00:00.000Z")).isEqualTo(noon)
        assertThat(IsoDates.parse("2024-12-03T14:30:00+02:30")).isEqualTo(noon)
        assertThat(IsoDates.parse("2024-12-03T09:00:00-0300")).isEqualTo(noon)
        assertThat(IsoDates.parse("2024-12-03")).isEqualTo(noon - 12 * 60 * 60 * 1000)
        assertThat(IsoDates.parse(IsoDates.format(noon + 123))).isEqualTo(noon)
        assertThat(IsoDates.format(noon + 123)).isEqualTo("2024-12-03T12:00:00.123Z")
    }

    @Test
    fun `a missing or broken date is no date`() {
        for (text in listOf(null, "", "yesterday", "1970-01-01T00:00:00.000Z", "2024-12-03T12")) {
            assertThat(IsoDates.parse(text)).isNull()
        }
    }

    @Test
    fun `the game can't take all the memory`() {
        val smallest = GameSettings.memory.range.first
        for (total in listOf(1024, 1900, 2048, 3000, 4096, 6000, 8192, 16384)) {
            val highest = EngineSettings.highestMemory(total, is32Bit = false)
            assertThat(highest).isAtMost(total)
            assertThat((highest - smallest) % GameSettings.memory.step).isEqualTo(0)
        }
        assertThat(EngineSettings.highestMemory(8192, is32Bit = false)).isAtLeast(7000)
        assertThat(EngineSettings.highestMemory(8192, is32Bit = true)).isAtMost(1024)
    }
}
