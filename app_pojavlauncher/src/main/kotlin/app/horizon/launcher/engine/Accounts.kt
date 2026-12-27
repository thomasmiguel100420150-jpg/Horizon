package app.horizon.launcher.engine

import kotlinx.coroutines.flow.StateFlow

enum class AccountKind {
    /** Signed in with Microsoft and owns Minecraft: Java Edition. */
    Microsoft,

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
)

data class AccountsState(
    val loaded: Boolean = false,
    val accounts: List<Account> = emptyList(),
    val currentName: String? = null,
) {
    val current: Account? get() = accounts.firstOrNull { it.name == currentName }

    /** Offline accounts need one account that owns the game. */
    val ownsGame: Boolean get() = accounts.any { it.kind == AccountKind.Microsoft }

    /** Mods, and the game's files, are for players who own it. The demo has neither. */
    val canUseMods: Boolean get() = ownsGame && current?.kind != AccountKind.Demo
}

sealed interface SignInState {
    data object Idle : SignInState

    /** [step] goes from 0 to [STEPS]. */
    data class Working(val step: Int, val renewing: Boolean) : SignInState

    data class Done(val account: Account) : SignInState

    data class Failed(val message: UiText, val details: String?, val renewing: Boolean) : SignInState

    companion object {
        const val STEPS = 5
    }
}

/** Why a name can't be used for an offline account. */
enum class OfflineNameProblem { TooShort, TooLong, WrongCharacters, AlreadyUsed }

interface AccountRepository {
    val state: StateFlow<AccountsState>
    val signIn: StateFlow<SignInState>

    /** Reads the accounts from disk again. */
    fun refresh()

    fun select(name: String)

    fun remove(name: String)

    /** Adds an offline account and selects it. Check the name with [offlineNameProblem] first. */
    fun addOffline(name: String)

    /** Finishes a Microsoft sign-in with the code that the sign-in page returned. */
    fun signIn(authorizationCode: String)

    /** Renews the current Microsoft session when it has expired. Does nothing otherwise. */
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
