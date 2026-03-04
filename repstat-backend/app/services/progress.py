from dataclasses import dataclass
from typing import List


@dataclass
class ProgressPoint:
    label: str
    value: float


def build_session_progress_series() -> List[ProgressPoint]:
    """
    Placeholder for future progress chart calculations.
    Keeps chart-specific logic out of routers once implemented.
    """
    return []
