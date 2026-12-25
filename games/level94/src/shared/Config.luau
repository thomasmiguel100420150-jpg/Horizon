--!strict
-- Todos os números ajustáveis do jogo ficam aqui.
return {
	Build = "level94-0.1.0",
	KeysNeeded = 6,
	LoopRadius = 560, -- passou daqui, a colina "se repete"
	TerrainHalf = 832,
	Cycle = { Day = 150, Dusk = 25, Night = 110, Dawn = 25 },
	Move = { Walk = 10, Sprint = 18, StaminaSeconds = 6, RecoverSeconds = 9 },
	Entity = {
		Base = 3,
		PerPlayer = 1,
		Max = 8,
		Fps = 12, -- quadros por segundo do stop-motion
		WanderSpeed = 7,
		ChaseSpeed = 15.5,
		SightRange = 60,
		FlashlightBonus = 40,
		SprintBonus = 30,
		LoseSeconds = 5,
		CatchDistance = 4.5,
		SpawnMin = 130,
		SpawnMax = 280,
	},
	Camera = {
		BaseFov = 72,
		SprintFov = 80,
		Vertical = 0.17, -- studs de subida e descida por passo
		Lateral = 0.11, -- studs para cada lado
		RollDeg = 0.55,
		PitchDeg = 0.5,
		SprintScale = 1.8,
		StrafeRollDeg = 1.6,
		TurnRollDeg = 2.2,
		HandheldDeg = 0.35,
	},
}
