// LZ_Conteo: lleva la lista de objetos vivos del servidor (items y vehículos).
// Al guardar los separa en: suelo (sueltos en el mundo), jugadores y guardado (carpas, barriles, puertas, carros).
class LZ_Conteo
{
	static ref map<EntityAI, int> s_Vivos;

	static map<EntityAI, int> Vivos()
	{
		if (!s_Vivos)
			s_Vivos = new map<EntityAI, int>;
		return s_Vivos;
	}

	static void Agregar(EntityAI ent)
	{
		if (!ent || !GetGame() || !GetGame().IsServer())
			return;
		Vivos().Set(ent, 1);
	}

	static void Quitar(EntityAI ent)
	{
		if (!ent || !s_Vivos)
			return;
		s_Vivos.Remove(ent);
	}
}

modded class ItemBase
{
	override void EEInit()
	{
		super.EEInit();
		LZ_Conteo.Agregar(this);
	}

	override void EEDelete(EntityAI parent)
	{
		LZ_Conteo.Quitar(this);
		super.EEDelete(parent);
	}
}

modded class CarScript
{
	override void EEInit()
	{
		super.EEInit();
		LZ_Conteo.Agregar(this);
	}

	override void EEDelete(EntityAI parent)
	{
		LZ_Conteo.Quitar(this);
		super.EEDelete(parent);
	}
}
