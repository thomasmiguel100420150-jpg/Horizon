plugins {
    id("com.android.library")
}

android {
    namespace = "dev.alexytomi.androidnsbypass"
    compileSdk {
        version = release(37) { minorApiLevel = 1 }
    }
    // The same version as app_pojavlauncher, so that one NDK is enough.
    ndkVersion = "27.3.13750724"

    buildFeatures {
        prefabPublishing = true
    }

    defaultConfig {
        minSdk = 24
        externalNativeBuild {
            cmake {
                cppFlags("-std=c++17")
                // The second one is needed by phones with 16 KB memory pages.
                arguments("-DANDROID_STL=c++_shared", "-DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON")
            }
        }
    }

    externalNativeBuild {
        cmake {
            path("src/main/cpp/CMakeLists.txt")
            version = "3.22.1"
        }
    }

    prefab {
        create("androidnsbypass") {
            headers = "src/main/cpp/include"
        }
    }

    buildTypes {
        getByName("debug") {
            matchingFallbacks += listOf("debug")
        }

        create("proguard") {
            matchingFallbacks += listOf("debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
}
