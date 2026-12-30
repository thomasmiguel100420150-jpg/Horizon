package app.horizon.oneui;

import static org.junit.Assert.*;

import org.junit.Test;

public class VersionTest {
    private static String check(String file) {
        return Version.parse(file).compare(Version.parse("S911BXXU3BWK5"));
    }

    @Test
    public void compares() {
        assertTrue(check("AP_S911BXXU3AWH1_REV00.tar.md5").contains("✅"));
        assertTrue(check("CSC_OXM_S911BOXM3AWH1_REV00.tar.md5").contains("✅"));
        assertTrue(check("BL_S911BXXU2AWH1_X.tar.md5").contains("bloqueia"));
        assertTrue(check("BL_S918BXXU3AWH1_X.tar.md5").contains("outro modelo"));
        assertTrue(check("BL_S911BXXU3CXA1_X.tar.md5").contains("não é mais antiga"));
        assertTrue(check("BL_S911BXXUAAWH1_X.tar.md5").contains("não tem volta"));
        assertNull(Version.parse("foto_da_praia.zip"));
    }
}
