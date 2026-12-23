// Cada 2 minutos escribe $profile:LZ_Conteo/conteo.txt (tipo <TAB> cantidad), que lee DayZ Types Studio.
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
		string dir = "$profile:LZ_Conteo";
		if (!FileExist(dir))
			MakeDirectory(dir);
		FileHandle f = OpenFile(dir + "/conteo.txt", FileMode.WRITE);
		if (!f)
			return;
		FPrintln(f, "#LZ_Conteo");
		map<string, int> m = LZ_Conteo.Cuenta();
		for (int i = 0; i < m.Count(); i++)
		{
			FPrintln(f, m.GetKey(i) + "\t" + m.GetElement(i).ToString());
		}
		FPrintln(f, "#fin");
		CloseFile(f);
	}
}
