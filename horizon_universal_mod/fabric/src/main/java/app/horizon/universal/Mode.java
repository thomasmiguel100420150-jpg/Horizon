package app.horizon.universal;

import net.minecraft.text.Text;
import net.minecraft.util.Formatting;

/** The powers of the Universal Remote, in the order sneak + right click cycles through them. */
public enum Mode {
    BURACO_NEGRO("Buraco Negro", "suga tudo e devora os blocos", Formatting.DARK_PURPLE),
    TSUNAMI("Tsunami", "onda gigante na direção que você olha", Formatting.AQUA),
    VULCAO("Vulcão", "ergue um vulcão que entra em erupção", Formatting.RED),
    TORNADO("Tornado", "funil que arranca blocos e lança mobs", Formatting.GRAY),
    METEOROS("Chuva de Meteoros", "meteoros em chamas caem do céu", Formatting.GOLD),
    TEMPESTADE("Tempestade", "anéis de raios e trovoada", Formatting.YELLOW),
    TERREMOTO("Terremoto", "abre fendas no chão e tudo treme", Formatting.DARK_GREEN),
    QUARTA_DIMENSAO("Quarta Dimensão", "atravessa para a 4ª dimensão e volta", Formatting.LIGHT_PURPLE);

    public final String title;
    public final String description;
    public final Formatting color;

    Mode(String title, String description, Formatting color) {
        this.title = title;
        this.description = description;
        this.color = color;
    }

    public Mode next() {
        Mode[] all = values();
        return all[(ordinal() + 1) % all.length];
    }

    public Text label() {
        return Text.literal("✦ " + title).formatted(color, Formatting.BOLD)
                .append(Text.literal(" — " + description).formatted(Formatting.WHITE));
    }
}
