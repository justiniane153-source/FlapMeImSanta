package com.santa.game.repository;

import com.santa.game.model.PlayerState;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PlayerStateRepository extends JpaRepository<PlayerState, String> {
}
