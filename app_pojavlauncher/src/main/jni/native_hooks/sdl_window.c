//
// Several SDL windows on Android, which has room for one.
//
// Since 26.3 Minecraft opens three windows when it draws with OpenGL: a hidden one to make the context with,
// a second hidden one to see whether the driver allows that, and then the one with the game. SDL makes the first
// of them on Android and answers "Android only supports one window" to the rest. So they share it: whoever asks
// for another window gets the same one again, and it closes when the last of them is destroyed.
//
// LWJGL calls SDL by address, which no hook sees, so custom_dlsym gives it the address of these functions instead.
//

#include "native_hooks.h"
#include "utils.h"
#include "log.h"
#include "SDL3/SDL.h"

#include <dlfcn.h>
#include <string.h>

DECL_DLSYM(SDL_CreateWindow)
DECL_DLSYM(SDL_DestroyWindow)
DECL_DLSYM(SDL_GetWindowFlags)
DECL_DLSYM(SDL_GetWindowFromID)
DECL_DLSYM(SDL_GetWindowID)
DECL_DLSYM(SDL_SetWindowTitle)
DECL_DLSYM(SDL_ShowWindow)

#define GRAPHICS_FLAGS (SDL_WINDOW_OPENGL | SDL_WINDOW_VULKAN | SDL_WINDOW_METAL)

static SDL_CreateWindow_t original_create;
static SDL_DestroyWindow_t original_destroy;

// SDL wants its window functions to be called from one thread only, so this needs no lock
static SDL_Window *shared_window;
static SDL_WindowID shared_window_id;
static int shared_window_users;

static SDL_Window *create_shared_window(const char *title, int w, int h, SDL_WindowFlags flags) {
    void *sdl = dlopen("libSDL3.so", RTLD_NOLOAD);

    if (shared_window != NULL) {
        // SDL_Quit closes the windows that are still open
        SET_DLSYM_PTR(sdl, SDL_GetWindowFromID);
        if (SDL_GetWindowFromID_p(shared_window_id) != shared_window) shared_window = NULL;
    }

    if (shared_window == NULL) {
        // The hidden window comes first, but it becomes the one with the game. A window that can't be resized would
        // turn the screen to its own shape, which is upright for the hidden one.
        if (flags & SDL_WINDOW_HIDDEN) {
            flags &= ~(SDL_WINDOW_UTILITY | SDL_WINDOW_NOT_FOCUSABLE);
            flags |= SDL_WINDOW_RESIZABLE | SDL_WINDOW_HIGH_PIXEL_DENSITY;
        }
        SDL_Window *window = original_create(title, w, h, flags);
        if (window != NULL) {
            SET_DLSYM_PTR(sdl, SDL_GetWindowID);
            shared_window = window;
            shared_window_id = SDL_GetWindowID_p(window);
            shared_window_users = 1;
        }
        return window;
    }

    SET_DLSYM_PTR(sdl, SDL_GetWindowFlags);
    if ((SDL_GetWindowFlags_p(shared_window) & GRAPHICS_FLAGS) != (flags & GRAPHICS_FLAGS)) {
        // OpenGL and Vulkan can't draw to the same window, SDL says that there is no room for another one
        return original_create(title, w, h, flags);
    }

    shared_window_users++;
    LOGI("Sharing the SDL window, users: %d", shared_window_users);
    SET_DLSYM_PTR(sdl, SDL_SetWindowTitle);
    SDL_SetWindowTitle_p(shared_window, title);
    if (!(flags & SDL_WINDOW_HIDDEN)) {
        SET_DLSYM_PTR(sdl, SDL_ShowWindow);
        SDL_ShowWindow_p(shared_window);
    }
    return shared_window;
}

static void destroy_shared_window(SDL_Window *window) {
    if (window != NULL && window == shared_window) {
        if (--shared_window_users > 0) return;
        shared_window = NULL;
    }
    original_destroy(window);
}

void *sdl_window_function(const char *symbol, void *original) {
    if (original == NULL) return NULL;
    if (strcmp(symbol, "SDL_CreateWindow") == 0) {
        original_create = (SDL_CreateWindow_t) original;
        return create_shared_window;
    }
    if (strcmp(symbol, "SDL_DestroyWindow") == 0) {
        original_destroy = (SDL_DestroyWindow_t) original;
        return destroy_shared_window;
    }
    return original;
}
