"""Puertos: lo que el dominio necesita del exterior. Cada uno tiene su adaptador en adaptadores/ (y un doble en tests/)."""
from typing import Protocol


class Oido(Protocol):
    def escuchar(self, espera_max: float | None = None) -> str:
        """Bloquea hasta captar una frase y devuelve su texto ('' si no hubo voz en `espera_max` s)."""


class Voz(Protocol):
    def hablar(self, texto: str) -> None:
        """Dice el texto en voz alta y bloquea hasta terminar."""


class Cerebro(Protocol):
    def pensar(self, texto: str) -> str:
        """Responde a lo que dijo el usuario."""

    def recordar(self, usuario: str, asistente: str) -> None:
        """Añade al historial un intercambio que no pasó por el modelo (p. ej. un saludo)."""
