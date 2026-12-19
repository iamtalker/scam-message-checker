package kr.iamtalker.scamcheck

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MessengersTest {
    @Test fun usable() {
        assertFalse(Messengers.usable(null)); assertFalse(Messengers.usable("  "))
        assertFalse(Messengers.usable("사진을 보냈습니다.")); assertFalse(Messengers.usable("3개의 새 메시지"))
        assertTrue(Messengers.usable("엄마 나 폰 고장났어 상품권 사줘"))
    }
    @Test fun dedup() {
        assertTrue(Messengers.firstTime("a|b|c", 1_000)); assertFalse(Messengers.firstTime("a|b|c", 60_000))
        assertTrue(Messengers.firstTime("a|b|c", 200_000))   // 2분 뒤에는 다시 점검
    }
    @Test fun knownApps() { assertEquals("카카오톡", Messengers.apps["com.kakao.talk"]) }
    @Test fun kakaoPhishingIsFlagged() {
        val e = ScamEngine(java.io.File("src/main/assets/rules.json").readText(Charsets.UTF_8))
        assertTrue(e.analyze("엄마 나야 핸드폰 물에 빠져서 번호 바뀜. 카톡 추가해줘 급해").score >= 40)
    }
}
