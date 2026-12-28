package app.horizon.launcher.engine

import kotlinx.coroutines.flow.StateFlow

enum class AccountKind {
    /** Signed in with Microsoft and owns Minecraft: Java Edition. */
    Microsoft,

    /** Signed in with Ely.by, which has its own skins and servers. */
    ElyBy,

    /** A name used without signing in. */
    Offline,

    /** Signed in with Microsoft, but without a copy of the game. */
    Demo,
}

data class Account(
    val name: String,
    val kind: AccountKind,
    /** File with a picture of the player's head, when there is one. */
    val avatarPath: String? = null,
    /** Different from the name when the player can have the same one somewhere else. */
    val id: String = name,
)

data class AccountsState(
    val loaded: Boolean = false,
    val accounts: List<Account> = emptyList(),
    val currentId: String? = null,
    /**
     * Signing in once with a Microsoft account that has the game is enough. Offline and Ely.by accounts then
     * have all of it, even after that account was removed again. Until then they play the demo.
     */
    val ownsGame: Boolean = accounts.any { it.kind == AccountKind.Microsoft },
) {
    val current: Account? get() = accounts.firstOrNull { it.id == currentId }

    /** Mods, and the game's files, are for players who own it. The demo has neither. */
    val canUseMods: Boolean get() = ownsGame && current?.kind != AccountKind.Demo

    /** True when the selected account only gets Mojang's free demo. */
    val playsDemo: Boolean get() = current != null && !canUseMods
}

enum class SignInPurpose {
    /** The player adds an account, and goes on with it. */
    AddAccount,

    /** The player shows that they own the game, and goes on with the account they had. */
    UnlockGame,

    /** The session of an account is renewed in the background. */
    Renewal,
}

sealed interface SignInState {
    data object Idle : SignInState

    /** [step] goes from 0 to [STEPS]. */
    data class Working(val step: Int, val purpose: SignInPurpose) : SignInState

    data class Done(val account: Account, val purpose: SignInPurpose = SignInPurpose.AddAccount) : SignInState

    data class Failed(
        val message: UiText,
        val details: String?,
        val purpose: SignInPurpose,
        val kind: AccountKind = AccountKind.Microsoft,
    ) : SignInState

    companion object {
        const val STEPS = 5
    }
}

/** What came back from Ely.by. */
sealed interface ElyByAnswer {
    data object SignedIn : ElyByAnswer

    /** The account is protected, so the player also has to type the code from their authenticator app. */
    data object CodeNeeded : ElyByAnswer

    data class Refused(val reason: UiText) : ElyByAnswer
}

/** Why a name can't be used for an offline account. */
enum class OfflineNameProblem { TooShort, TooLong, WrongCharacters, AlreadyUsed }

interface AccountRepository {
    val state: StateFlow<AccountsState>
    val signIn: StateFlow<SignInState>

    /** Reads the accounts from disk again. */
    fun refresh()

    fun select(id: String)

    fun remove(id: String)

    /** Adds an offline account and selects it. Check the name with [offlineNameProblem] first. */
    fun addOffline(name: String)

    /** Signs in with Ely.by and selects the account. [code] is empty unless Ely.by asked for one. */
    suspend fun signInElyBy(login: String, password: String, code: String): ElyByAnswer

    /** Finishes a Microsoft sign-in with the code that the sign-in page returned. */
    fun signIn(authorizationCode: String, purpose: SignInPurpose)

    /** Renews the session of the current account when it has expired. Does nothing otherwise. */
    fun renewSessionIfNeeded()

    /** Clears [SignInState.Done] and [SignInState.Failed] once the player has seen them. */
    fun acknowledgeSignIn()
}

private val OfflineNameCharacters = Regex("[a-zA-Z0-9_]*")

/** The rules Minecraft has for player names. Returns null when [name] is fine. */
fun offlineNameProblem(name: String, existing: Collection<String>): OfflineNameProblem? = when {
    !OfflineNameCharacters.matches(name) -> OfflineNameProblem.WrongCharacters
    name.length < 3 -> OfflineNameProblem.TooShort
    name.length > 16 -> OfflineNameProblem.TooLong
    existing.any { it.equals(name, ignoreCase = true) } -> OfflineNameProblem.AlreadyUsed
    else -> null
}
