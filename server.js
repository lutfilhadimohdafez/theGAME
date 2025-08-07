const { createServer } = require('http');
const { Server } = require('socket.io');
const next = require('next');

const dev = process.env.NODE_ENV !== 'production';
const app = next({ dev });
const handle = app.getRequestHandler();

// Game state
const gameState = {
  players: new Map(),
  flags: new Map(),
  attacks: []
};

// Sample flags/challenges
const flags = [
  {
    id: 'flag1',
    clue: 'Kalau jumpa berita sahih nak buat apa?',
    answer: 'TA_P_ST_JA_NG',
    hints: [
      'Think about social media responsibility',
      'What do you do when you find real news?',
      'SHARE is the key'
    ],
    difficulty: 'easy',
    points: 100
  },
  {
    id: 'flag2',
    clue: 'Base64: SGFjayBNeSBCb3g=',
    answer: 'HACK_MY_BOX',
    hints: [
      'This is encoded text',
      'Try base64 decoding',
      'The answer is the decoded text with spaces as underscores'
    ],
    difficulty: 'medium',
    points: 200
  }
];

// Initialize flags in game state
flags.forEach(flag => {
  gameState.flags.set(flag.id, {
    ...flag,
    solved: false,
    solvedBy: []
  });
});

app.prepare().then(() => {
  const server = createServer((req, res) => {
    handle(req, res);
  });

  const io = new Server(server, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    // Player joins the game
    socket.on('join-game', (playerData) => {
      const player = {
        id: socket.id,
        name: playerData.name,
        score: 0,
        coins: 100,
        solvedFlags: [],
        isAttacking: false,
        lastAttack: null,
        joinedAt: Date.now()
      };

      gameState.players.set(socket.id, player);
      
      // Send current game state to the new player
      socket.emit('game-state', {
        flags: Array.from(gameState.flags.values()).map(flag => ({
          id: flag.id,
          clue: flag.clue,
          difficulty: flag.difficulty,
          points: flag.points,
          solved: flag.solved
        })),
        player: player
      });

      // Broadcast updated leaderboard
      broadcastLeaderboard();
      
      // Send welcome message
      socket.emit('game-message', {
        type: 'info',
        message: `Welcome to Hack My Box, ${player.name}!`
      });
    });

    // Handle flag submission
    socket.on('submit-flag', (data) => {
      const player = gameState.players.get(socket.id);
      if (!player) return;

      const flag = gameState.flags.get(data.flagId);
      if (!flag) return;

      // Check if already solved by this player
      if (player.solvedFlags.includes(data.flagId)) {
        socket.emit('flag-result', {
          success: false,
          message: 'You have already solved this flag!'
        });
        return;
      }

      // Check answer
      if (data.answer.toUpperCase() === flag.answer.toUpperCase()) {
        // Correct answer
        player.score += flag.points;
        player.solvedFlags.push(data.flagId);
        flag.solvedBy.push(player.id);

        socket.emit('flag-result', {
          success: true,
          message: `Correct! You earned ${flag.points} points!`,
          points: flag.points
        });

        // Broadcast to leaderboard
        broadcastLeaderboard();
        
        // Broadcast achievement
        io.emit('player-achievement', {
          playerName: player.name,
          flagId: data.flagId,
          points: flag.points
        });

      } else {
        // Wrong answer
        socket.emit('flag-result', {
          success: false,
          message: 'Incorrect flag. Try again!'
        });
      }
    });

    // Handle hint purchase
    socket.on('buy-hint', (data) => {
      const player = gameState.players.get(socket.id);
      if (!player) return;

      const flag = gameState.flags.get(data.flagId);
      if (!flag) return;

      const hintCost = 10;
      if (player.coins < hintCost) {
        socket.emit('hint-result', {
          success: false,
          message: 'Not enough coins!'
        });
        return;
      }

      player.coins -= hintCost;
      const hintIndex = Math.min(data.hintIndex || 0, flag.hints.length - 1);
      
      socket.emit('hint-result', {
        success: true,
        hint: flag.hints[hintIndex],
        coinsLeft: player.coins
      });
    });

    // Handle attacks
    socket.on('launch-attack', (data) => {
      const attacker = gameState.players.get(socket.id);
      if (!attacker) return;

      const attackCost = data.attackType === 'sleep' ? 10 : 
                        data.attackType === 'jam' ? 50 : 100;

      if (attacker.coins < attackCost) {
        socket.emit('attack-result', {
          success: false,
          message: 'Not enough coins!'
        });
        return;
      }

      // Check cooldown
      if (attacker.lastAttack && Date.now() - attacker.lastAttack < 30000) {
        socket.emit('attack-result', {
          success: false,
          message: 'Attack on cooldown! Wait 30 seconds.'
        });
        return;
      }

      attacker.coins -= attackCost;
      attacker.lastAttack = Date.now();
      attacker.isAttacking = true;

      const attack = {
        id: Date.now(),
        attacker: attacker.name,
        type: data.attackType,
        timestamp: Date.now(),
        duration: data.attackType === 'sleep' ? 10000 : 5000
      };

      gameState.attacks.push(attack);

      // Broadcast attack to all players and leaderboard
      io.emit('attack-launched', attack);
      
      socket.emit('attack-result', {
        success: true,
        message: `${data.attackType} attack launched!`,
        coinsLeft: attacker.coins
      });

      // Remove attack after duration
      setTimeout(() => {
        gameState.attacks = gameState.attacks.filter(a => a.id !== attack.id);
        attacker.isAttacking = false;
        io.emit('attack-ended', attack.id);
      }, attack.duration);
    });

    // Handle disconnect
    socket.on('disconnect', () => {
      console.log('User disconnected:', socket.id);
      gameState.players.delete(socket.id);
      broadcastLeaderboard();
    });
  });

  function broadcastLeaderboard() {
    const leaderboard = Array.from(gameState.players.values())
      .sort((a, b) => b.score - a.score)
      .map((player, index) => ({
        rank: index + 1,
        name: player.name,
        score: player.score,
        solvedFlags: player.solvedFlags.length,
        isAttacking: player.isAttacking
      }));

    io.emit('leaderboard-update', {
      leaderboard,
      attacks: gameState.attacks,
      totalPlayers: gameState.players.size
    });
  }

  const PORT = process.env.PORT || 3000;
  server.listen(PORT, (err) => {
    if (err) throw err;
    console.log(`> Ready on http://localhost:${PORT}`);
  });
});