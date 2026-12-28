package app.horizon.launcher.engine.amethyst

import android.content.Context
import android.graphics.Bitmap
import android.util.Log
import app.horizon.launcher.engine.Account
import app.horizon.launcher.engine.AccountKind
import app.horizon.launcher.engine.AccountRepository
import app.horizon.launcher.engine.AccountsState
import app.horizon.launcher.engine.ElyByAnswer
import app.horizon.launcher.engine.SignInState
import app.horizon.launcher.engine.UiText
import app.horizon.launcher.engine.offlineNameProblem
import java.io.File
import java.io.IOException
import java.util.UUID
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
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
import net.kdt.pojavlaunch.authenticator.elyby.ElyByClient
import net.kdt.pojavlaunch.authenticator.elyby.ElyByCodeNeededException
import net.kdt.pojavlaunch.authenticator.elyby.ElyByGame
import net.kdt.pojavlaunch.authenticator.elyby.ElyByRefusedException
import net.kdt.pojavlaunch.authenticator.elyby.ElyBySession
import net.kdt.pojavlaunch.authenticator.elyby.faceOfSkin
import net.kdt.pojavlaunch.authenticator.microsoft.MicrosoftBackgroundLogin
import net.kdt.pojavlaunch.authenticator.microsoft.PresentedException
import net.kdt.pojavlaunch.value.MinecraftAccount

internal class EngineAccounts(
    private val context: Context,
    private val scope: CoroutineScope,
    /** Runs one piece of work at a time, so that the account files are never written twice at once. */
    private val dispatcher: CoroutineDispatcher,
    private val elyBy: ElyByClient = ElyByClient(),
) : AccountRepository {
    private val _state = MutableStateFlow(AccountsState())
    override val state: StateFlow<AccountsState> = _state.asStateFlow()

    private val _signIn = MutableStateFlow<SignInState>(SignInState.Idle)
    override val signIn: StateFlow<SignInState> = _signIn.asStateFlow()

    override fun refresh() = onDisk { publish() }

    override fun select(id: String) = onDisk {
        setCurrent(id)
        publish()
        renewExpiredSession()
    }

    override fun remove(id: String) = onDisk {
        deleteFiles(id)
        if (PojavProfile.getCurrentProfileName(context) == id) {
            val next = PojavProfile.getAllProfiles().map { it.toAccount() }.minByOrNull { it.kind }
            setCurrent(next?.id)
        }
        publish()
    }

    override fun addOffline(name: String) = onDisk {
        val names = PojavProfile.getAllProfilesList()
        if (!Tools.hasOnlineProfile() || offlineNameProblem(name, names) != null) return@onDisk
        MinecraftAccount().apply {
            username = name
            // The id that servers without accounts give to this name, so the player is the same one everywhere.
            profileId = UUID.nameUUIDFromBytes("OfflinePlayer:$name".toByteArray()).toString()
        }.save()
        setCurrent(name)
        publish()
    }

    override suspend fun signInElyBy(login: String, password: String, code: String): ElyByAnswer =
        withContext(Dispatchers.IO) {
            if (!Tools.hasOnlineProfile()) return@withContext ElyByAnswer.Refused(UiText(R.string.ui_needs_account))
            try {
                val clientToken = UUID.randomUUID().toString()
                val session = elyBy.signIn(login, password, code, clientToken)
                val account = withContext(dispatcher) {
                    saveElyBy(session, clientToken).also {
                        setCurrent(it.id)
                        publish()
                    }
                }
                _signIn.value = SignInState.Done(account.toAccount())
                scope.launch(Dispatchers.IO) { fetchElyByExtras(account) }
                ElyByAnswer.SignedIn
            } catch (_: ElyByCodeNeededException) {
                if (code.isEmpty()) ElyByAnswer.CodeNeeded else ElyByAnswer.Refused(UiText(R.string.ui_elyby_wrong_code))
            } catch (e: ElyByRefusedException) {
                val reason = when {
                    "Invalid credentials" !in e.message.orEmpty() -> UiText(R.string.ui_elyby_refused, e.message)
                    code.isEmpty() -> UiText(R.string.ui_elyby_wrong)
                    else -> UiText(R.string.ui_elyby_wrong_code)
                }
                ElyByAnswer.Refused(reason)
            } catch (e: IOException) {
                Log.w(TAG, "Failed to sign in with Ely.by", e)
                val online = Tools.isOnline(context)
                ElyByAnswer.Refused(UiText(if (online) R.string.ui_elyby_unavailable else R.string.ui_sign_in_no_connection))
            }
        }

    private fun saveElyBy(session: ElyBySession, clientToken: String) = MinecraftAccount().also {
        it.isElyBy = true
        it.username = session.playerName
        it.profileId = session.playerId
        it.accessToken = session.accessToken
        it.clientToken = clientToken
        it.expiresAt = System.currentTimeMillis() + ELY_BY_RENEWAL_MS
        it.save()
    }

    /** What the game needs to use Ely.by, and the player's face. The account works before they are here. */
    private suspend fun fetchElyByExtras(account: MinecraftAccount) {
        try {
            ElyByGame.prepare(elyBy)
        } catch (e: IOException) {
            Log.w(TAG, "Failed to get the servers of Ely.by", e)
        }
        try {
            val face = elyBy.skin(account.username)?.let { faceOfSkin(it) } ?: return
            MinecraftAccount.getSkinFaceFile(account.id).outputStream().use { face.compress(Bitmap.CompressFormat.PNG, 100, it) }
            withContext(dispatcher) { publish() }
        } catch (e: IOException) {
            Log.w(TAG, "Failed to get the skin from Ely.by", e)
        }
    }

    private fun renewElyBy(account: MinecraftAccount) {
        if (!startSigningIn(renewing = true)) return
        scope.launch(Dispatchers.IO) {
            _signIn.value = try {
                val session = elyBy.refresh(account.accessToken, account.clientToken)
                val renewed = withContext(dispatcher) {
                    // The player can have removed the account in the meantime.
                    if (MinecraftAccount.load(account.id) == null) return@withContext null
                    saveElyBy(session, account.clientToken).also {
                        if (it.id != account.id) replaceWith(it.id, old = account.id)
                        publish()
                    }
                }
                if (renewed != null) fetchElyByExtras(renewed)
                SignInState.Idle
            } catch (e: ElyByRefusedException) {
                SignInState.Failed(UiText(R.string.ui_session_expired_elyby), e.message, renewing = true, AccountKind.ElyBy)
            } catch (e: IOException) {
                // The old session can still be good, and the next start tries again.
                Log.w(TAG, "Failed to renew the Ely.by session", e)
                SignInState.Idle
            }
        }
    }

    /** The player has a new name. */
    private fun replaceWith(id: String, old: String) {
        val wasCurrent = PojavProfile.getCurrentProfileName(context) == old
        deleteFiles(old)
        if (wasCurrent) setCurrent(id)
    }

    override fun signIn(authorizationCode: String) = logIn(authorizationCode, renewedName = null)

    override fun renewSessionIfNeeded() = onDisk { renewExpiredSession() }

    private fun renewExpiredSession() {
        val account = PojavProfile.getCurrentProfileContent(context, null) ?: return
        if (System.currentTimeMillis() <= account.expiresAt || !Tools.isOnline(context)) return
        if (account.isMicrosoft) logIn(account.msaRefreshToken, renewedName = account.username)
        if (account.isElyBy) renewElyBy(account)
    }

    /** Renews the session when needed and waits for it, but never long enough to keep the player from playing. */
    suspend fun ensureFreshSession() {
        withContext(dispatcher) { renewExpiredSession() }
        withTimeoutOrNull(SESSION_TIMEOUT_MS) { signIn.first { it !is SignInState.Working } }
        withContext(Dispatchers.IO) {
            val account = PojavProfile.getCurrentProfileContent(context, null) ?: return@withContext
            if (account.isElyBy && !ElyByGame.isPrepared && Tools.isOnline(context)) fetchElyByExtras(account)
        }
    }

    override fun acknowledgeSignIn() {
        if (_signIn.value !is SignInState.Working) _signIn.value = SignInState.Idle
    }

    /** Returns false when the player is already being signed in. */
    private fun startSigningIn(renewing: Boolean): Boolean {
        while (true) {
            val before = _signIn.value
            if (before is SignInState.Working) return false
            if (_signIn.compareAndSet(before, SignInState.Working(0, renewing))) return true
        }
    }

    private fun logIn(code: String, renewedName: String?) {
        val renewing = renewedName != null
        if (!startSigningIn(renewing)) return
        MicrosoftBackgroundLogin(renewing, code).performLogin(
            { step -> _signIn.value = SignInState.Working(step, renewing) },
            { account -> onLoggedIn(account, renewedName) },
            { error -> _signIn.value = error.toFailure(renewing) },
        )
    }

    private fun onLoggedIn(account: MinecraftAccount, renewedName: String?) = onDisk {
        if (renewedName == null) {
            setCurrent(account.id)
        } else if (renewedName != account.username && !account.isDemo) {
            // The player changed their name on minecraft.net.
            replaceWith(account.id, old = renewedName)
        }
        publish()
        _signIn.value = if (renewedName == null) SignInState.Done(account.toAccount()) else SignInState.Idle
    }

    private fun publish() {
        val accounts = PojavProfile.getAllProfiles().map { it.toAccount() }.sortedBy { it.name.lowercase() }
        var current = PojavProfile.getCurrentProfileName(context)
        if (accounts.isNotEmpty() && accounts.none { it.id == current }) {
            current = accounts.minBy { it.kind }.id
            setCurrent(current)
        }
        _state.value = AccountsState(loaded = true, accounts, current.ifEmpty { null }, ownsGame = Tools.hasOnlineProfile())
    }

    private fun setCurrent(id: String?) {
        PojavProfile.setCurrentProfile(context, id)
        // Demo accounts keep their game files in a folder of their own.
        Tools.switchDemo(Tools.isDemoProfile(context))
    }

    private fun deleteFiles(id: String) {
        File(Tools.DIR_ACCOUNT_NEW, "$id.json").delete()
        MinecraftAccount.getSkinFaceFile(id).delete()
    }

    private fun MinecraftAccount.toAccount() = Account(
        name = username,
        kind = when {
            isElyBy -> AccountKind.ElyBy
            isDemo -> AccountKind.Demo
            isLocal -> AccountKind.Offline
            else -> AccountKind.Microsoft
        },
        avatarPath = MinecraftAccount.getSkinFaceFile(id).takeIf { !isLocal && it.length() > 0 }?.path,
        id = id,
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

        /** Ely.by doesn't say how long a session lasts, so it is renewed twice a day. */
        const val ELY_BY_RENEWAL_MS = 12 * 60 * 60 * 1_000L
    }
}
