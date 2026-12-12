from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.core.dependencies import GoalPipeline, SessionId
from app.domains.workspace.schemas import SessionView

from .schemas import EarthRequest, GoalDepartureRequest
from .service import WorldService

router = APIRouter(prefix="/api/goals")


async def world_service(request: Request) -> WorldService:
    return request.app.state.container.world


World = Annotated[WorldService, Depends(world_service)]


@router.post("/depart", response_model=SessionView)
async def goal_depart(
    body: GoalDepartureRequest, sid: SessionId, requests: GoalPipeline, world: World
):
    return await requests.run(sid, "depart", body.model_dump(mode="json"), world.depart_plaza)


@router.post("/world", response_model=SessionView)
async def goal_world(body: EarthRequest, sid: SessionId, requests: GoalPipeline, world: World):
    operation = {"begin": world.begin, "link": world.link, "depart": world.depart}[body.action]
    return await requests.run(sid, "world", body.model_dump(mode="json"), operation)
