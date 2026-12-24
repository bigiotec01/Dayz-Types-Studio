// Cada 2 minutos escribe $profile:LZ_Conteo/conteo.txt que lee DayZ Types Studio.
// Formato: tipo <TAB> suelo <TAB> jugadores <TAB> guardado
modded class MissionServer
{
	protected float m_LZConteoTiempo;

	override void OnUpdate(float timeslice)
	{
		super.OnUpdate(timeslice);
		m_LZConteoTiempo += timeslice;
		if (m_LZConteoTiempo >= 120)
		{
			m_LZConteoTiempo = 0;
			LZ_ConteoGuardar();
		}
	}

	void LZ_ConteoGuardar()
	{
		map<string, ref array<int>> cuenta = new map<string, ref array<int>>;
		map<EntityAI, int> vivos = LZ_Conteo.Vivos();
		for (int i = 0; i < vivos.Count(); i++)
		{
			EntityAI ent = vivos.GetKey(i);
			if (!ent)
				continue;
			int col = 0;
			if (ent.GetHierarchyParent())
			{
				col = 2;
				EntityAI raiz = ent.GetHierarchyRoot();
				if (raiz && raiz.IsInherited(Man))
					col = 1;
			}
			string tipo = ent.GetType();
			array<int> a;
			if (!cuenta.Find(tipo, a))
			{
				a = new array<int>;
				a.Insert(0);
				a.Insert(0);
				a.Insert(0);
				cuenta.Set(tipo, a);
			}
			a.Set(col, a.Get(col) + 1);
		}

		string dir = "$profile:LZ_Conteo";
		if (!FileExist(dir))
			MakeDirectory(dir);
		FileHandle f = OpenFile(dir + "/conteo.txt", FileMode.WRITE);
		if (!f)
			return;
		FPrintln(f, "#LZ_Conteo v2 suelo jugadores guardado");
		for (int j = 0; j < cuenta.Count(); j++)
		{
			array<int> c = cuenta.GetElement(j);
			FPrintln(f, cuenta.GetKey(j) + "\t" + c.Get(0).ToString() + "\t" + c.Get(1).ToString() + "\t" + c.Get(2).ToString());
		}
		FPrintln(f, "#fin");
		CloseFile(f);
	}
}
