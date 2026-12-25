--!strict
-- Câmera de quem anda de verdade, só com números. Nada aqui conhece Instances.
--
--  * o corpo está mais BAIXO quando o calcanhar toca o chão e mais ALTO no meio da passada
--  * a cabeça desliza para o lado do pé de apoio (um ciclo = dois passos)
--  * cada calcanhar dá um tranco curto numa mola, separado do balanço
--  * parado, sobra a respiração e o tremor de quem segura uma filmadora
local CameraMotion = {}

export type Input = {
	dt: number,
	speed: number, -- studs/s no plano
	grounded: boolean,
	strafe: number, -- -1 esquerda, 1 direita
	turn: number, -- velocidade de giro, rad/s (positivo = esquerda)
	fallSpeed: number, -- studs/s para baixo
	sprint: number, -- 0..1
	scale: number, -- opção de acessibilidade, 0..1
}

export type Pose = { x: number, y: number, pitch: number, yaw: number, roll: number, step: number }

local function expAlpha(rate: number, dt: number): number
	return 1 - math.exp(-rate * dt)
end

function CameraMotion.new()
	return {
		phase = 0, amount = 0, time = 0, strafe = 0, turn = 0, foot = 0,
		dip = 0, dipV = 0, wasGrounded = true, lastFall = 0,
	}
end

export type State = typeof(CameraMotion.new())

function CameraMotion.stepsPerSecond(speed: number): number
	return 0.9 + 0.1 * speed
end

function CameraMotion.update(s: State, i: Input, c: any): Pose
	local dt = math.min(i.dt, 0.1)
	s.time += dt
	local moving = i.grounded and i.speed > 0.8
	s.amount += ((if moving then 1 else 0) - s.amount) * expAlpha(if moving then 7 else 9, dt)

	local step = 0
	if moving then
		s.phase += math.pi * CameraMotion.stepsPerSecond(i.speed) * dt
		local foot = math.floor(s.phase / math.pi)
		if foot ~= s.foot then
			s.foot = foot
			step = if foot % 2 == 0 then 1 else 2
			s.dipV -= 0.9 * (1 + i.sprint) -- tranco do calcanhar
		end
	end

	if i.grounded and not s.wasGrounded then
		s.dipV -= math.clamp(s.lastFall * 0.16, 0, 9) -- joelhos dobrando na queda
	end
	if not i.grounded then
		s.lastFall = math.max(i.fallSpeed, 0)
	end
	s.wasGrounded = i.grounded

	-- mola amortecida, em subpassos para dar o mesmo resultado em 30 e 144 fps
	local n = math.max(1, math.ceil(dt / (1 / 240)))
	local h = dt / n
	for _ = 1, n do
		s.dipV += (-150 * s.dip - 17 * s.dipV) * h
		s.dip += s.dipV * h
	end

	s.strafe += (i.strafe - s.strafe) * expAlpha(6, dt)
	s.turn += (math.clamp(i.turn / 4, -1, 1) - s.turn) * expAlpha(8, dt)

	local amp = s.amount * (1 + (c.SprintScale - 1) * i.sprint)
	local side = math.sin(s.phase)
	local lift = math.sqrt(side * side + 0.02) -- |sin| com a ponta arredondada
	local breath = math.sin(s.time * 1.5)
	local rad = math.rad
	local hand = c.HandheldDeg * (1 + 0.6 * i.sprint)

	local pose = {
		x = c.Lateral * amp * side,
		y = c.Vertical * amp * (lift - 0.62) * 2 + s.dip + 0.025 * breath * (1 - s.amount * 0.6),
		pitch = rad(c.PitchDeg) * amp * (0.62 - lift) * 2 + s.dip * 0.05
			+ rad(hand) * math.noise(s.time * 0.45, 3.1, 0) + rad(0.12) * breath,
		yaw = rad(c.PitchDeg * 0.6) * amp * math.sin(s.phase + 0.6) + rad(hand) * math.noise(s.time * 0.4, 9.7, 0),
		roll = -rad(c.RollDeg) * amp * side - rad(c.StrafeRollDeg) * s.strafe * s.amount
			+ rad(c.TurnRollDeg) * s.turn + rad(hand * 0.7) * math.noise(s.time * 0.35, 17.3, 0),
		step = step,
	}
	local k = i.scale
	pose.x *= k
	pose.y *= k
	pose.pitch *= k
	pose.yaw *= k
	pose.roll *= k
	return pose
end

return CameraMotion
