plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "app.vessel"
    compileSdk = 36
    defaultConfig {
        applicationId = "app.vessel"
        minSdk = 31
        targetSdk = 36
        versionCode = 5
        versionName = "0.3.2"
        ndk { abiFilters += "arm64-v8a" }
    }
    buildFeatures { compose = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    // The engine is an executable; Android only runs files it unpacked to nativeLibraryDir.
    testOptions { unitTests.isIncludeAndroidResources = true }
    packaging { jniLibs { useLegacyPackaging = true; keepDebugSymbols += "**/*.so" } }
    androidResources { noCompress += listOf("img", "kernel") }
}
kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }

dependencies {
    implementation(platform("androidx.compose:compose-bom:2025.10.01"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.activity:activity-compose:1.11.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.9.4")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
    testImplementation("org.robolectric:robolectric:4.16")
    testImplementation(platform("androidx.compose:compose-bom:2025.10.01"))
    testImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}

val checkEngine by tasks.registering {
    val need = listOf("src/main/jniLibs/arm64-v8a/libvesselengine.so", "src/main/jniLibs/arm64-v8a/libvessellzfse.so", "src/main/assets/helper/initrd.img").map { file(it) }
    doLast {
        need.filterNot { it.exists() }.takeIf { it.isNotEmpty() }?.let {
            throw GradleException("Missing ${it.joinToString { f -> f.name }}. Run engine/build-engine.sh and engine/build-helper.sh first.")
        }
    }
}
tasks.named("preBuild") { dependsOn(checkEngine) }

tasks.withType<Test>().configureEach {
    // Optional mirror for Robolectric's own downloads: -PmavenMirror=https://...
    (findProperty("mavenMirror") as String?)?.let { systemProperty("robolectric.dependency.repo.url", it) }
    inputs.property("engine", System.getenv("VESSEL_ENGINE") ?: "")
    // Optional folder with a libvessellzfse.so built for this computer, for the tests that install iOS.
    System.getenv("VESSEL_LZFSE")?.let { jvmArgs("-Djava.library.path=$it", "-Xmx2g"); inputs.property("lzfse", it) }
    testLogging { events("passed", "failed", "skipped"); showStandardStreams = true; exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL }
}
