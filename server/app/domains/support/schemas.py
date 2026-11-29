from pydantic import Field

from app.core.schemas import Model


class SupportReturnRequest(Model):
    request_id: str = Field(min_length=1, max_length=100)
    support_epoch: int = Field(ge=0)
    message: str = Field(min_length=1, max_length=2000)
