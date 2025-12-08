from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_db
from app.core.auth import get_current_user
from app.models.user import User
from app.schemas.block import WorkoutBlockCreate, WorkoutBlockRead
from app.crud import block as crud_block

router = APIRouter(
    prefix="/blocks",
    tags=["blocks"],
    responses={404: {"description": "Not found"}},
)


@router.get("/", response_model=List[WorkoutBlockRead])
def read_blocks(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return crud_block.get_blocks(db, skip=skip, limit=limit)


@router.post("/", response_model=WorkoutBlockRead, status_code=status.HTTP_201_CREATED)
def create_block(
    block: WorkoutBlockCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return crud_block.create_block(db=db, block=block)


@router.put("/{block_id}", response_model=WorkoutBlockRead)
def update_block(
    block_id: int,
    block_update: WorkoutBlockCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db_block = crud_block.get_block(db, block_id=block_id)
    if not db_block:
        raise HTTPException(status_code=404, detail="Workout block not found")

    return crud_block.update_block(db=db, db_block=db_block, block_update=block_update)


@router.delete("/{block_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_block(
    block_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db_block = crud_block.get_block(db, block_id=block_id)
    if not db_block:
        raise HTTPException(status_code=404, detail="Workout block not found")

    crud_block.delete_block(db=db, block_id=block_id)
    return None
