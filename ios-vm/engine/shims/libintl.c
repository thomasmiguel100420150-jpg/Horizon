#include "libintl.h"
char *gettext(const char *s) { return (char *)s; }
char *dgettext(const char *d, const char *s) { return (char *)s; }
char *dcgettext(const char *d, const char *s, int c) { return (char *)s; }
char *ngettext(const char *a, const char *b, unsigned long n) { return (char *)(n == 1 ? a : b); }
char *dngettext(const char *d, const char *a, const char *b, unsigned long n) { return (char *)(n == 1 ? a : b); }
char *textdomain(const char *d) { return (char *)d; }
char *bindtextdomain(const char *d, const char *p) { return (char *)p; }
char *bind_textdomain_codeset(const char *d, const char *c) { return (char *)c; }
