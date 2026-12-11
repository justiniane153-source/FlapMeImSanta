package com.santa.game.dto;

import java.util.Map;

public class GameDtos {

    public record StateResponse(
            String playerId,
            int highScore,
            int shopPoints,
            Map<String, Integer> inventory,
            boolean musicEnabled,
            boolean sfxEnabled
    ) {}

    public record RunResultRequest(
            int score,
            int giftsCollected
    ) {}

    public record BuyRequest(
            String type
    ) {}

    public record BuyResponse(
            boolean ok,
            String message,
            String awardedType,
            StateResponse state
    ) {}

    public record UseRequest(
            String type
    ) {}

    public record SoundRequest(
            boolean musicEnabled,
            boolean sfxEnabled
    ) {}
}
