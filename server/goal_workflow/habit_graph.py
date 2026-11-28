"""Compatibility import for callers using the former workflow name."""

from .main_graph import build_main_graph as build_habit_graph

__all__ = ["build_habit_graph"]
