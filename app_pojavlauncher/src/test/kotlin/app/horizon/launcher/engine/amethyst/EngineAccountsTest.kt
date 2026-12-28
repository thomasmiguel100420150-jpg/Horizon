package app.horizon.launcher.engine.amethyst

import android.app.Application
import android.content.Context
import android.net.ConnectivityManager
import android.util.Base64
import androidx.preference.PreferenceManager
import androidx.test.ext.junit.runners.AndroidJUnit4
import app.horizon.launcher.engine.Account
import app.horizon.launcher.engine.AccountKind
import app.horizon.launcher.engine.AccountsState
import app.horizon.launcher.engine.ElyByAnswer
import app.horizon.launcher.engine.SignInState
import app.horizon.launcher.engine.UiText
import com.google.common.truth.Truth.assertThat
import java.io.File
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import mockwebserver3.MockResponse
import net.kdt.pojavlaunch.R
import net.kdt.pojavlaunch.Tools
import net.kdt.pojavlaunch.authenticator.elyby.ElyByGame
import net.kdt.pojavlaunch.authenticator.elyby.FakeElyBy
import net.kdt.pojavlaunch.prefs.LauncherPreferences
import net.kdt.pojavlaunch.value.MinecraftAccount
import org.junit.After
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** The real accounts of the engine, with files on disk and a small Ely.by. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = Application::class, sdk = [35])
class EngineAccountsTest {
    @get:Rule
    val folder = TemporaryFolder()

    @get:Rule
    val elyBy = FakeElyBy()

    private val context: Context = RuntimeEnvironment.getApplication()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    @OptIn(ExperimentalCoroutinesApi::class)
    private val accounts by lazy { EngineAccounts(context, scope, Dispatchers.IO.limitedParallelism(1), elyBy.client()) }

    @Before
    fun setUp() {
        Tools.initEarlyConstants(context)
        Tools.DIR_DATA = folder.newFolder("data").path
        Tools.DIR_CACHE = folder.newFolder("cache")
        Tools.DIR_GAME_HOME = folder.newFolder("games").path
        Tools.DIR_ACCOUNT_NEW = folder.newFolder("accounts").path
        LauncherPreferences.DEFAULT_PREF = PreferenceManager.getDefaultSharedPreferences(context)
    }

    @After
    fun tearDown() = scope.cancel()

    private fun saveMicrosoftAccount(name: String = "RiverStone") = MinecraftAccount().apply {
        username = name
        accessToken = "microsoft-token"
        isMicrosoft = true
        expiresAt = Long.MAX_VALUE
    }.save()

    private fun saved(id: String) = checkNotNull(MinecraftAccount.load(id)) { "$id isn't on disk" }

    /** Waits until the accounts are like this. Everything happens in the background. */
    private fun waitFor(condition: (AccountsState) -> Boolean): AccountsState =
        runBlocking { withTimeout(10_000) { accounts.state.first { it.loaded && condition(it) } } }

    private fun signIn(password: String = "right", code: String = "") =
        runBlocking { accounts.signInElyBy("river@example.com", password, code) }

    private fun reason(answer: ElyByAnswer) = ((answer as ElyByAnswer.Refused).reason as UiText.Resource).id

    private fun startWithTheGame() {
        saveMicrosoftAccount()
        accounts.refresh()
        waitFor { it.ownsGame }
    }

    @Test
    fun `without the game there are no other accounts`() {
        accounts.addOffline("Birch_7")
        accounts.refresh()
        assertThat(waitFor { true }).isEqualTo(AccountsState(loaded = true, ownsGame = false))
        assertThat(reason(signIn())).isEqualTo(R.string.ui_needs_account)
        assertThat(elyBy.requests).isEmpty()
        assertThat(Tools.canDownloadGame(context)).isFalse()
    }

    @Test
    fun `one Microsoft sign-in is enough for the other accounts`() {
        startWithTheGame()
        accounts.remove("RiverStone")
        waitFor { it.accounts.isEmpty() }
        accounts.addOffline("Birch_7")

        val state = waitFor { it.accounts.isNotEmpty() }
        assertThat(state.ownsGame).isTrue()
        assertThat(state.current).isEqualTo(Account("Birch_7", AccountKind.Offline))
        assertThat(Tools.canDownloadGame(context)).isTrue()
        // The id every server without accounts gives to this name
        assertThat(saved("Birch_7").profileId).isEqualTo("3216d838-7885-37d5-9bbf-85a5af7c9e0a")
    }

    @Test
    fun `an Ely_by account doesn't replace a Microsoft one with the same name`() {
        startWithTheGame()
        elyBy.skin = FakeElyBy.greenFaceWithRedHat()
        assertThat(signIn()).isEqualTo(ElyByAnswer.SignedIn)

        val state = waitFor { it.current?.avatarPath != null }
        assertThat(state.accounts.map { it.name to it.kind })
            .containsExactly("RiverStone" to AccountKind.Microsoft, "RiverStone" to AccountKind.ElyBy)
        assertThat(state.current?.kind).isEqualTo(AccountKind.ElyBy)
        assertThat((accounts.signIn.value as SignInState.Done).account.kind).isEqualTo(AccountKind.ElyBy)
        assertThat(saved("RiverStone").accessToken).isEqualTo("microsoft-token")
        assertThat(saved("RiverStone@ely.by").accessToken).isEqualTo(elyBy.accessToken)
        assertThat(File(Tools.DIR_ACCOUNT_NEW, "RiverStone@ely.by.json").readText()).doesNotContain("right")

        accounts.remove("RiverStone@ely.by")
        assertThat(waitFor { it.accounts.size == 1 }.current?.kind).isEqualTo(AccountKind.Microsoft)
        assertThat(Tools.DIR_CACHE.list()).isEmpty()
    }

    @Test
    fun `the game gets what it needs for Ely_by`() {
        startWithTheGame()
        assertThat(ElyByGame.getJavaArguments()).isEmpty()
        signIn()
        runBlocking { withTimeout(10_000) { while (!ElyByGame.isPrepared) kotlinx.coroutines.delay(20) } }
        assertThat(ElyByGame.getJavaArguments()).isEmpty() // The agent isn't unpacked yet
        val agent = File(Tools.DIR_DATA, "authlib_injector/authlib-injector.jar")
        agent.parentFile!!.mkdirs()
        agent.writeText("")

        val description = Base64.encodeToString(elyBy.description.toByteArray(), Base64.NO_WRAP)
        assertThat(ElyByGame.getJavaArguments()).containsExactly(
            "-javaagent:$agent=${elyBy.apiAddress}",
            "-Dauthlibinjector.yggdrasil.prefetched=$description",
        ).inOrder()

        // Half a file, because the launcher was closed while writing it
        File(Tools.DIR_DATA, "ely_by_server.json").writeText("{\"address\":\"htt")
        assertThat(ElyByGame.isPrepared).isFalse()
        assertThat(ElyByGame.getJavaArguments()).isEmpty()
    }

    @Test
    fun `says why Ely_by didn't let the player in`() {
        startWithTheGame()
        assertThat(reason(signIn(password = "wrong"))).isEqualTo(R.string.ui_elyby_wrong)
        elyBy.code = "123456"
        assertThat(signIn()).isEqualTo(ElyByAnswer.CodeNeeded)
        assertThat(reason(signIn(code = "000000"))).isEqualTo(R.string.ui_elyby_wrong_code)
        assertThat(signIn(code = "123456")).isEqualTo(ElyByAnswer.SignedIn)

        elyBy.brokenWith = MockResponse(401, body = """{"errorMessage":"This account has been suspended."}""")
        assertThat(signIn()).isEqualTo(
            ElyByAnswer.Refused(UiText(R.string.ui_elyby_refused, "This account has been suspended.")),
        )
        elyBy.brokenWith = MockResponse(503)
        assertThat(reason(signIn())).isEqualTo(R.string.ui_elyby_unavailable)
        goOffline()
        assertThat(reason(signIn())).isEqualTo(R.string.ui_sign_in_no_connection)
    }

    private fun goOffline() =
        shadowOf(context.getSystemService(ConnectivityManager::class.java)).setActiveNetworkInfo(null)

    private fun signInAndLetItExpire(): String {
        startWithTheGame()
        signIn()
        accounts.acknowledgeSignIn()
        val account = saved("RiverStone@ely.by")
        assertThat(account.expiresAt).isGreaterThan(System.currentTimeMillis() + TimeUnit.HOURS.toMillis(1))
        account.expiresAt = System.currentTimeMillis() - 1
        account.save()
        return account.accessToken
    }

    @Test
    fun `renews an old Ely_by session before the game starts`() {
        val oldToken = signInAndLetItExpire()
        runBlocking { accounts.ensureFreshSession() }
        val renewed = saved("RiverStone@ely.by")
        assertThat(renewed.accessToken).isNotEqualTo(oldToken)
        assertThat(renewed.accessToken).isEqualTo(elyBy.accessToken)
        assertThat(renewed.expiresAt).isGreaterThan(System.currentTimeMillis())
        assertThat(accounts.signIn.value).isEqualTo(SignInState.Idle)
    }

    @Test
    fun `follows a new name on Ely_by`() {
        signInAndLetItExpire()
        elyBy.playerName = "MountainStone"
        runBlocking { accounts.ensureFreshSession() }
        val state = waitFor { it.current?.name == "MountainStone" }
        assertThat(state.accounts.map { it.id }).containsExactly("MountainStone@ely.by", "RiverStone")
    }

    @Test
    fun `asks for a new sign-in only when Ely_by ended the session`() {
        val oldToken = signInAndLetItExpire()
        elyBy.brokenWith = MockResponse(503)
        runBlocking { accounts.ensureFreshSession() }
        assertThat(accounts.signIn.value).isEqualTo(SignInState.Idle)
        assertThat(saved("RiverStone@ely.by").accessToken).isEqualTo(oldToken)

        elyBy.brokenWith = null
        elyBy.endSessions()
        runBlocking { accounts.ensureFreshSession() }
        val failure = accounts.signIn.value as SignInState.Failed
        assertThat(failure.kind).isEqualTo(AccountKind.ElyBy)
        assertThat(failure.renewing).isTrue()
        assertThat(saved("RiverStone@ely.by").accessToken).isEqualTo(oldToken)
    }
}
