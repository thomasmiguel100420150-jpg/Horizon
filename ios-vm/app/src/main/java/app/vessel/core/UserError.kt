package app.vessel.core

/** An error whose text is written for the person using the app. */
class UserError(val title: String, val detail: String, cause: Throwable? = null) : Exception("$title: $detail", cause)
