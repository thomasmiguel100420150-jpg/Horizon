package app.horizon.launcher.engine.amethyst

import android.content.Context
import android.util.Log
import app.horizon.launcher.engine.Account
import app.horizon.launcher.engine.AccountKind
import app.horizon.launcher.engine.AccountRepository
import app.horizon.launcher.engine.AccountsState
import app.horizon.launcher.engine.SignInState
import app.horizon.launcher.engine.UiText
import app.horizon.launcher.engine.offlineNameProblem
import java.io.File
import java.io.IOException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import net.kdt.pojavlaunch.PojavProfile
import net.kdt.pojavlaunch.R
import net.kdt.pojavlaunch.Tools
import net.kdt.pojavlaunch.authenticator.microsoft.MicrosoftBackgroundLogin
import net.kdt.pojavlaunch.authenticator.microsoft.PresentedException
import net.kdt.pojavlaunch.value.MinecraftAccount

internal class EngineAccounts(
    private val context: Context,
    private val scope: CoroutineScope,
    /** Runs one piece of work at a time, so that the account files are never written twice at once. */
    private val dispatcher: CoroutineDispatcher,
) : AccountRepository {
    private val _state = MutableStateFlow(AccountsState())
    override val state: StateFlow<AccountsState> = _state.asStateFlow()

    private val _signIn = MutableStateFlow<SignInState>(SignInState.Idle)
    override val signIn: StateFlow<SignInState> = _signIn.asStateFlow()

    override fun refresh() = onDisk { publish() }

    override fun select(name: String) = onDisk {
        setCurrent(name)
        publish()
        renewExpiredSession()
    }

    override fun remove(name: String) = onDisk {
        deleteFiles(name)
        if (PojavProfile.getCurrentProfileName(context) == name) {
            val next = PojavProfile.getAllProfiles().map { it.toAccount() }.minByOrNull { it.kind }
            setCurrent(next?.name)
        }
        publish()
    }

    override fun addOffline(name: String) = onDisk {
        // Offline accounts are for players who already own the game.
        val names = PojavProfile.getAllProfilesList()
        if (!Tools.hasOnlineProfile() || offlineNameProblem(name, names) != null) return@onDisk
        MinecraftAccount().apply { username = name }.save()
        setCurrent(name)
        publish()
    }

    override fun signIn(authorizationCode: String) = logIn(authorizationCode, renewedName = null)

    override fun renewSessionIfNeeded() = onDisk { renewExpiredSession() }

    private fun renewExpiredSession() {
        val account = PojavProfile.getCurrentProfileContent(context, null) ?: return
        val expired = account.isMicrosoft && System.currentTimeMillis() > account.expiresAt
        if (expired && Tools.isOnline(context)) logIn(account.msaRefreshToken, renewedName = account.username)
    }

    /** Renews the session when needed and waits for it, but never long enough to keep the player from playing. */
    suspend fun ensureFreshSession() {
        withContext(dispatcher) { renewExpiredSession() }
        withTimeoutOrNull(SESSION_TIMEOUT_MS) { signIn.first { it !is SignInState.Working } }
    }

    override fun acknowledgeSignIn() {
        if (_signIn.value !is SignInState.Working) _signIn.value = SignInState.Idle
    }

    private fun logIn(code: String, renewedName: String?) {
        val renewing = renewedName != null
        while (true) {
            val before = _signIn.value
            if (before is SignInState.Working) return
            if (_signIn.compareAndSet(before, SignInState.Working(0, renewing))) break
        }
        MicrosoftBackgroundLogin(renewing, code).performLogin(
            { step -> _signIn.value = SignInState.Working(step, renewing) },
            { account -> onLoggedIn(account, renewedName) },
            { error -> _signIn.value = error.toFailure(renewing) },
        )
    }

    private fun onLoggedIn(account: MinecraftAccount, renewedName: String?) = onDisk {
        if (renewedName == null) {
            setCurrent(account.username)
        } else if (renewedName != account.username && !account.isDemo) {
            // The player changed their name on minecraft.net.
            deleteFiles(renewedName)
            setCurrent(account.username)
        }
        publish()
        _signIn.value = if (renewedName == null) SignInState.Done(account.toAccount()) else SignInState.Idle
    }

    private fun publish() {
        val accounts = PojavProfile.getAllProfiles().map { it.toAccount() }.sortedBy { it.name.lowercase() }
        var current = PojavProfile.getCurrentProfileName(context)
        if (accounts.isNotEmpty() && accounts.none { it.name == current }) {
            current = accounts.minBy { it.kind }.name
            setCurrent(current)
        }
        _state.value = AccountsState(loaded = true, accounts = accounts, currentName = current.ifEmpty { null })
    }

    private fun setCurrent(name: String?) {
        PojavProfile.setCurrentProfile(context, name)
        // Demo accounts keep their game files in a folder of their own.
        Tools.switchDemo(Tools.isDemoProfile(context))
    }

    private fun deleteFiles(name: String) {
        File(Tools.DIR_ACCOUNT_NEW, "$name.json").delete()
        avatarOf(name).delete()
    }

    private fun avatarOf(name: String) = File(Tools.DIR_CACHE, "$name.png")

    private fun MinecraftAccount.toAccount() = Account(
        name = username,
        kind = when {
            isDemo -> AccountKind.Demo
            isLocal -> AccountKind.Offline
            else -> AccountKind.Microsoft
        },
        avatarPath = avatarOf(username).takeIf { !isLocal && it.length() > 0 }?.path,
    )

    private fun Throwable.toFailure(renewing: Boolean): SignInState.Failed = when (this) {
        is PresentedException ->
            SignInState.Failed(UiText.Resource(localizationStringId, extraArgs.toList()), cause?.message, renewing)
        is IOException -> SignInState.Failed(UiText(R.string.ui_sign_in_no_connection), toString(), renewing)
        else -> SignInState.Failed(UiText(R.string.ui_sign_in_failed), toString(), renewing)
    }

    private fun onDisk(work: suspend () -> Unit) {
        scope.launch(dispatcher) {
            try {
                work()
            } catch (e: IOException) {
                Log.e(TAG, "Failed to change the accounts", e)
                publish()
            }
        }
    }

    private companion object {
        const val TAG = "EngineAccounts"
        const val SESSION_TIMEOUT_MS = 20_000L
    }
}
