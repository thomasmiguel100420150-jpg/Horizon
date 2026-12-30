package app.horizon.oneui;

import java.util.Scanner;

/** Roda dentro do Shizuku, com o usuário shell. Só sabe fazer um comando. */
public class ShellService extends IShell.Stub {
    @Override
    public void destroy() {
        System.exit(0);
    }

    /** Retorna o erro; se der certo, o celular desliga e nada volta. */
    @Override
    public String rebootDownload() {
        try {
            Process p = new ProcessBuilder("reboot", "download").redirectErrorStream(true).start();
            String out;
            try (Scanner s = new Scanner(p.getInputStream()).useDelimiter("\\A")) {
                out = s.hasNext() ? s.next().trim() : "";
            }
            int code = p.waitFor();
            return code == 0 ? "" : "código " + code + " " + out;
        } catch (Exception e) {
            return e.toString();
        }
    }
}
