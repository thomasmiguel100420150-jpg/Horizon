# Calculadora Glass

Fossify Calculator 1.4.0 com visual Liquid Glass (GPL-3.0, ver `LICENSE`).
O código do efeito fica em `app/src/main/kotlin/org/fossify/math/views/LiquidGlass.kt`.

## Compilar

Precisa de JDK 21 e do Android SDK 36.

```bash
git clone https://github.com/FossifyOrg/calculator && cd calculator
git checkout c41367b
git apply ../liquid-glass.patch   # ajuste o caminho
./gradlew assembleFossRelease --no-configuration-cache
```

Sem `keystore.properties`, o APK é assinado com a chave de debug da máquina. Um APK
assinado com outra chave só instala depois de desinstalar o anterior.
