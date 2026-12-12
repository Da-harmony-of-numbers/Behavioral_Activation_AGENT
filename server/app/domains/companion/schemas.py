from datetime import date
from typing import Literal

from pydantic import Field

from app.core.schemas import StrictModel
from app.domains.planning.schemas import LifeArea

Hair = Literal["short", "long", "bun", "curly", "cap"]
Outfit = Literal["red", "orange", "yellow", "green", "blue", "purple", "pink", "brown"]
Prop = Literal["none", "book", "ball", "flower", "cup", "broom", "pencil", "bag", "headphones"]


class CompanionRequest(StrictModel):
    title: str = Field(min_length=1, max_length=120)
    area: LifeArea | None = None


class CompanionDraft(StrictModel):
    name: str = Field(min_length=1, max_length=12)
    role: str = Field(min_length=1, max_length=24)
    greeting: str = Field(min_length=1, max_length=90)
    hair: Hair
    outfit: Outfit
    prop: Prop


class QuoteRequest(StrictModel):
    title: str = Field(min_length=1, max_length=120)
    role: str = Field(min_length=1, max_length=24)
    day: date


class Quote(StrictModel):
    text: str = Field(min_length=1, max_length=100)
