//
// Created by maks on 23.01.2025.
//

#ifndef POJAVLAUNCHER_NATIVE_HOOKS_H
#define POJAVLAUNCHER_NATIVE_HOOKS_H

#include <bytehook.h>

typedef bytehook_stub_t (*bytehook_hook_all_t)(const char *callee_path_name, const char *sym_name, void *new_func,
                                               bytehook_hooked_t hooked, void *hooked_arg);

void create_chmod_hooks(bytehook_hook_all_t bytehook_hook_all_p);
void create_sdl_hooks(bytehook_hook_all_t bytehook_hook_all_p);
void create_dlopen_hooks(bytehook_hook_all_t bytehook_hook_all_p);

// The function to use for this symbol of SDL3: one that lets a game have several windows, or the original
void *sdl_window_function(const char *symbol, void *original);

#endif //POJAVLAUNCHER_NATIVE_HOOKS_H
