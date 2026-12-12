from pydantic import BaseModel, ConfigDict


class StrictModel(BaseModel):
    """Base of the app.db contracts."""

    model_config = ConfigDict(extra="forbid")


class Model(BaseModel):
    """Base of the goal contracts."""

    model_config = ConfigDict(extra="forbid")
