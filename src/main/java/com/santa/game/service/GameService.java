package com.santa.game.service;

import com.santa.game.dto.GameDtos.*;
import com.santa.game.model.PlayerState;
import com.santa.game.repository.PlayerStateRepository;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ThreadLocalRandom;

@Service
public class GameService {

    private static final Map<String, Integer> COSTS = Map.of(
            "boost", 3,
            "skip", 5,
            "bomb", 4,
            "pass", 3,
            "mystery", 6
    );

    private static final Map<String, String> LABELS = Map.of(
            "boost", "Speed Boost",
            "skip", "Skip a Level",
            "bomb", "Ultimate Bomb",
            "pass", "Candy Cane Pass"
    );

    private static final List<String> PRIZE_TYPES = List.of("boost", "skip", "bomb", "pass");

    private final PlayerStateRepository repo;

    public GameService(PlayerStateRepository repo) {
        this.repo = repo;
    }

    public StateResponse getState(String id) {
        return toResponse(load(id));
    }

    public StateResponse recordRun(String id, RunResultRequest req) {
        PlayerState p = load(id);
        int score = Math.max(0, req.score());
        int gifts = Math.max(0, req.giftsCollected());
        if (score > p.getHighScore()) {
            p.setHighScore(score);
        }
        p.setShopPoints(p.getShopPoints() + gifts);
        return toResponse(repo.save(p));
    }

    public BuyResponse buyPowerup(String id, String rawType) {
        PlayerState p = load(id);
        String type = rawType == null ? "" : rawType.trim().toLowerCase();
        Integer cost = COSTS.get(type);
        if (cost == null) {
            return new BuyResponse(false, "Unknown power-up.", null, toResponse(p));
        }
        if (p.getShopPoints() < cost) {
            int need = cost - p.getShopPoints();
            String msg = "You need " + need + " more point" + (need == 1 ? "" : "s") + ". Collect gifts during a flight!";
            return new BuyResponse(false, msg, null, toResponse(p));
        }

        p.setShopPoints(p.getShopPoints() - cost);
        String awarded = type;
        if ("mystery".equals(type)) {
            awarded = PRIZE_TYPES.get(ThreadLocalRandom.current().nextInt(PRIZE_TYPES.size()));
        }
        addCount(p, awarded, 1);
        PlayerState saved = repo.save(p);

        String label = LABELS.get(awarded);
        String msg = "mystery".equals(type)
                ? "Surprise! " + label + " added to your flight gear."
                : label + " added to your flight gear.";
        return new BuyResponse(true, msg, awarded, toResponse(saved));
    }

    public BuyResponse usePowerup(String id, String rawType) {
        PlayerState p = load(id);
        String type = rawType == null ? "" : rawType.trim().toLowerCase();
        if (!LABELS.containsKey(type) || getCount(p, type) <= 0) {
            return new BuyResponse(false, "Power-up unavailable.", null, toResponse(p));
        }
        addCount(p, type, -1);
        PlayerState saved = repo.save(p);
        return new BuyResponse(true, LABELS.get(type) + " activated!", type, toResponse(saved));
    }

    public StateResponse updateSound(String id, SoundRequest req) {
        PlayerState p = load(id);
        p.setMusicEnabled(req.musicEnabled());
        p.setSfxEnabled(req.sfxEnabled());
        return toResponse(Objects.requireNonNull(repo.save(p)));
    }

    private PlayerState load(String id) {
        String key = Objects.requireNonNull((id == null || id.isBlank()) ? "default" : id.trim());
        return repo.findById(key).orElseGet(() -> repo.save(new PlayerState(key)));
    }

    private int getCount(PlayerState p, String type) {
        return switch (type) {
            case "boost" -> p.getBoostCount();
            case "skip" -> p.getSkipCount();
            case "bomb" -> p.getBombCount();
            case "pass" -> p.getPassCount();
            default -> 0;
        };
    }

    private void addCount(PlayerState p, String type, int delta) {
        switch (type) {
            case "boost" -> p.setBoostCount(Math.max(0, p.getBoostCount() + delta));
            case "skip" -> p.setSkipCount(Math.max(0, p.getSkipCount() + delta));
            case "bomb" -> p.setBombCount(Math.max(0, p.getBombCount() + delta));
            case "pass" -> p.setPassCount(Math.max(0, p.getPassCount() + delta));
        }
    }

    private StateResponse toResponse(PlayerState p) {
        Map<String, Integer> inv = new LinkedHashMap<>();
        inv.put("boost", p.getBoostCount());
        inv.put("skip", p.getSkipCount());
        inv.put("bomb", p.getBombCount());
        inv.put("pass", p.getPassCount());
        return new StateResponse(
                p.getId(),
                p.getHighScore(),
                p.getShopPoints(),
                inv,
                p.isMusicEnabled(),
                p.isSfxEnabled()
        );
    }
}