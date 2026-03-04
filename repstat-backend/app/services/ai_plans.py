from dataclasses import dataclass
from typing import List


@dataclass
class SuggestedPlan:
    name: str
    rationale: str


def suggest_plans() -> List[SuggestedPlan]:
    """
    Placeholder contract for future AI-powered workout suggestions.
    """
    return []
