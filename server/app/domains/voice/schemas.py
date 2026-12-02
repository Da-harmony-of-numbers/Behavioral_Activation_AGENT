from typing import Literal

from pydantic import Field

from app.core.schemas import StrictModel


class Utterance(StrictModel):
    """One final transcript from a voice call. The ID is the call's item ID, so a resend is saved once."""

    id: str = Field(min_length=1, max_length=100, pattern=r"^[\w-]+$")
    # A reply that the user cut off is kept, but it isn't shown to the agents again.
    role: Literal["user", "assistant", "assistant_interrupted"]
    text: str = Field(min_length=1, max_length=2000)


class UtterancesRequest(StrictModel):
    utterances: list[Utterance] = Field(min_length=1, max_length=20)
