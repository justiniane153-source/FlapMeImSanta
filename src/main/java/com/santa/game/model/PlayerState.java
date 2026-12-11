package com.santa.game.model;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "player_state")
public class PlayerState {

    @Id
    private String id;
    private int highScore;
    private int shopPoints;
    private int boostCount;
    private int skipCount;
    private int bombCount;
    private int passCount;
    private boolean musicEnabled = true;
    private boolean sfxEnabled = true;

    public PlayerState() {}

    public PlayerState(String id) {
        this.id = id;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public int getHighScore() { return highScore; }
    public void setHighScore(int highScore) { this.highScore = highScore; }

    public int getShopPoints() { return shopPoints; }
    public void setShopPoints(int shopPoints) { this.shopPoints = shopPoints; }

    public int getBoostCount() { return boostCount; }
    public void setBoostCount(int boostCount) { this.boostCount = boostCount; }

    public int getSkipCount() { return skipCount; }
    public void setSkipCount(int skipCount) { this.skipCount = skipCount; }

    public int getBombCount() { return bombCount; }
    public void setBombCount(int bombCount) { this.bombCount = bombCount; }

    public int getPassCount() { return passCount; }
    public void setPassCount(int passCount) { this.passCount = passCount; }

    public boolean isMusicEnabled() { return musicEnabled; }
    public void setMusicEnabled(boolean musicEnabled) { this.musicEnabled = musicEnabled; }

    public boolean isSfxEnabled() { return sfxEnabled; }
    public void setSfxEnabled(boolean sfxEnabled) { this.sfxEnabled = sfxEnabled; }
}
