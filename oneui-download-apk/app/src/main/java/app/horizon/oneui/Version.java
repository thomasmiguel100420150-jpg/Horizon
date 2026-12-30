package app.horizon.oneui;

import java.util.Locale;
import java.util.regex.Pattern;

/** Ex.: S911BXXU3AWK1 = modelo S911B, binário 3. */
final class Version {
    private static final Pattern FORMAT = Pattern.compile(
            "[A-Z]{1,3}\\d{2,4}[A-Z0-9]{0,3}[A-Z][A-Z0-9]{2}[0-9A-Z][A-Z]{2}[0-9A-Z]{2}");
    final String text;

    private Version(String text) {
        this.text = text;
    }

    static Version parse(String name) {
        for (String token : name.toUpperCase(Locale.ROOT).split("[^A-Z0-9]+")) {
            if (FORMAT.matcher(token).matches()) return new Version(token);
        }
        return null;
    }

    String model() {
        return text.substring(0, text.length() - 8);
    }

    char binary() {
        return text.charAt(text.length() - 5);
    }

    String build() {
        return text.substring(text.length() - 4);
    }

    /** Compara este firmware com o que está no celular. */
    String compare(Version phone) {
        String head = "Arquivo: " + text + "\nCelular: " + phone.text + "\n\n";
        if (!model().equals(phone.model()))
            return head + "❌ É de outro modelo (" + model() + "). Não use.";
        if (Character.digit(binary(), 36) < Character.digit(phone.binary(), 36))
            return head + "❌ Binário " + binary() + " é menor que o do celular (" + phone.binary()
                    + "). A Samsung bloqueia este downgrade.";
        String up = binary() == phone.binary() ? "" : "\n⚠️ O binário vai subir, e isso não tem volta.";
        if (build().compareTo(phone.build()) >= 0)
            return head + "⚠️ Modelo e binário servem, mas esta versão não é mais antiga que a atual." + up;
        return head + "✅ Modelo e binário permitem o downgrade." + up;
    }
}
