package com.santa.game.controller;

import com.santa.game.dto.GameDtos.*;
import com.santa.game.service.GameService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/game/{playerId}")
public class GameController {

    private final GameService service;

    public GameController(GameService service) {
        this.service = service;
    }

    @GetMapping
    public StateResponse getState(@PathVariable String playerId) {
        return service.getState(playerId);
    }

    @PostMapping("/run")
    public StateResponse recordRun(@PathVariable String playerId, @RequestBody RunResultRequest req) {
        return service.recordRun(playerId, req);
    }

    @PostMapping("/shop/buy")
    public BuyResponse buyPowerup(@PathVariable String playerId, @RequestBody BuyRequest req) {
        return service.buyPowerup(playerId, req.type());
    }

    @PostMapping("/powerup/use")
    public BuyResponse usePowerup(@PathVariable String playerId, @RequestBody UseRequest req) {
        return service.usePowerup(playerId, req.type());
    }

    @PutMapping("/sound")
    public StateResponse updateSound(@PathVariable String playerId, @RequestBody SoundRequest req) {
        return service.updateSound(playerId, req);
    }
}