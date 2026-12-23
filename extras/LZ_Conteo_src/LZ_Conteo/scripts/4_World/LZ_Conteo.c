// LZ_Conteo: cuenta cuántos objetos de cada tipo existen en el servidor (suelo, bases y jugadores).
// Solo servidor. Suma al crearse (EEInit) y resta al borrarse (EEDelete).
class LZ_Conteo
{
	static ref map<string, int> s_Cuenta;

	static map<string, int> Cuenta()
	{
		if (!s_Cuenta)
			s_Cuenta = new map<string, int>;
		return s_Cuenta;
	}

	static void Sumar(EntityAI ent, int delta)
	{
		if (!ent || !GetGame() || !GetGame().IsServer())
			return;
		string tipo = ent.GetType();
		map<string, int> m = Cuenta();
		int n = 0;
		m.Find(tipo, n);
		n = n + delta;
		if (n <= 0)
			m.Remove(tipo);
		else
			m.Set(tipo, n);
	}
}

modded class ItemBase
{
	override void EEInit()
	{
		super.EEInit();
		LZ_Conteo.Sumar(this, 1);
	}

	override void EEDelete(EntityAI parent)
	{
		super.EEDelete(parent);
		LZ_Conteo.Sumar(this, -1);
	}
}

modded class CarScript
{
	override void EEInit()
	{
		super.EEInit();
		LZ_Conteo.Sumar(this, 1);
	}

	override void EEDelete(EntityAI parent)
	{
		super.EEDelete(parent);
		LZ_Conteo.Sumar(this, -1);
	}
}
