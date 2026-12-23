V=${1:-34}; P=${2:-d}
py rend.py new.json ${P}1.png $V Slash1 Slash2 Slash3 Slash4 Slash5 Heavy1 Heavy2 Heavy3 Heavy4 &
py rend.py new.json ${P}2.png $V Great1 Great2 Great3 Great4 GreatH1 GreatH2 NGreat1 NGreat2 &
py rend.py new.json ${P}3.png $V Swift1 Swift2 Swift3 Swift4 Swift5 SwiftH1 SwiftH2 SwiftH3 NSwift1 &
py rend.py new.json ${P}4.png $V Axe1 Axe2 Axe3 AxeH1 AxeH2 AxeThrow NAxe1 NAxe2 NAxe3 &
wait
py rend.py new.json ${P}5.png $V NSlash1 NSlash2 NSlash3 NSlash4 NSlash5 NHeavy1 NHeavy2 NHeavy3 NHeavy4 &
py rend.py new.json ${P}6.png $V NGreat3 NGreat4 NGreatH1 NGreatH2 NAxeH1 NAxeH2 NAxeThrow &
py rend.py new.json ${P}7.png $V NSwift2 NSwift3 NSwift4 NSwift5 NSwiftH1 NSwiftH2 NSwiftH3 &
wait
