import os

# 기존 테스트는 우울 설문·안전 확인·지원 모드가 켜진 흐름을 검증한다.
os.environ.setdefault("BA_CARE_CHECKS", "true")
