"""Rule-based companions used when no language model is configured or it fails."""

import hashlib

from .schemas import CompanionDraft, CompanionRequest, Quote, QuoteRequest

# (keywords, name, role, hair, outfit, prop, greeting, sayings)
KINDS = [
    (
        ("산책", "걷", "운동", "달리", "뛰", "스트레칭", "체조"),
        "단비",
        "산책길 친구",
        "cap",
        "green",
        "ball",
        "바람이 좋은 날이에요. 몇 걸음만 같이 나가 볼까요?",
        (
            "한 걸음이면 충분해요. 나머지는 길이 데려다줘요.",
            "천천히 걸어도 앞으로 가는 건 똑같아요.",
            "오늘의 바람을 한 번 느껴 보는 것만으로도 좋아요.",
        ),
    ),
    (
        ("읽", "책", "공부", "자료", "보고서", "레포트", "메모", "발표"),
        "보리",
        "책방 지기",
        "bun",
        "blue",
        "book",
        "첫 페이지만 펼쳐도 반은 시작한 거예요.",
        (
            "한 줄을 읽으면 다음 줄이 조금 가까워져요.",
            "모르는 건 부끄러운 게 아니라 배울 자리가 있다는 뜻이에요.",
            "작게 시작한 공부가 가장 오래 남아요.",
        ),
    ),
    (
        ("청소", "정리", "쓰레기", "설거지", "빨래", "컵", "책상"),
        "모아",
        "정리 요정",
        "short",
        "yellow",
        "broom",
        "하나만 제자리에 두어도 방이 조금 숨을 쉬어요.",
        (
            "물건 하나를 제자리에 두는 것도 나를 돌보는 일이에요.",
            "깨끗해진 한 칸이 마음에도 한 칸의 여유를 줘요.",
            "다 치우지 않아도 괜찮아요. 오늘은 한 곳이면 돼요.",
        ),
    ),
    (
        ("요리", "밥", "식사", "먹", "물", "차"),
        "다온",
        "부엌 이웃",
        "curly",
        "orange",
        "cup",
        "따뜻한 한 모금부터 시작해 볼까요?",
        (
            "나를 위해 차린 한 끼는 작은 선물이에요.",
            "물 한 잔에도 하루를 다시 시작하는 힘이 있어요.",
            "배를 채우는 일은 마음을 채우는 첫걸음이에요.",
        ),
    ),
    (
        ("친구", "연락", "전화", "가족", "메시지", "인사", "대화"),
        "온새",
        "마을 우체부",
        "short",
        "red",
        "bag",
        "짧은 인사 한마디도 누군가에겐 큰 반가움이에요.",
        (
            "마음을 전하는 데는 긴 말이 필요하지 않아요.",
            "안부 한 줄이 서로를 조금 더 가깝게 해요.",
            "연결은 작은 인사에서 시작돼요.",
        ),
    ),
    (
        ("그림", "음악", "노래", "악기", "글쓰기", "일기", "사진", "만들"),
        "하람",
        "마을 악사",
        "long",
        "purple",
        "headphones",
        "잘하지 않아도 돼요. 즐거우면 그걸로 충분해요.",
        (
            "서툰 첫 줄이 있어야 좋은 다음 줄이 생겨요.",
            "만드는 동안의 즐거움이 가장 큰 결과예요.",
            "오늘의 작은 흔적이 내일의 내 모습이 돼요.",
        ),
    ),
]
DEFAULT = (
    (),
    "누리",
    "마을 이웃",
    "short",
    "pink",
    "flower",
    "오늘 할 일, 아주 작게 같이 시작해 봐요.",
    (
        "작은 시작이 모여 큰 하루가 돼요.",
        "어제보다 한 걸음이면 충분해요.",
        "할 수 있는 만큼이 가장 좋은 만큼이에요.",
    ),
)


def kind_of(title: str):
    return next((kind for kind in KINDS if any(word in title for word in kind[0])), DEFAULT)


class CompanionDemo:
    def draft(self, body: CompanionRequest) -> CompanionDraft:
        _, name, role, hair, outfit, prop, greeting, _ = kind_of(body.title)
        return CompanionDraft(
            name=name, role=role, greeting=greeting, hair=hair, outfit=outfit, prop=prop
        )

    def quote(self, body: QuoteRequest) -> Quote:
        sayings = kind_of(body.title)[7]
        seed = hashlib.sha256(f"{body.title}:{body.day.isoformat()}".encode()).digest()[0]
        return Quote(text=sayings[seed % len(sayings)])
