class CfgPatches
{
	class LZ_Conteo
	{
		units[] = {};
		weapons[] = {};
		requiredVersion = 0.1;
		requiredAddons[] = {"DZ_Data", "DZ_Scripts"};
	};
};

class CfgMods
{
	class LZ_Conteo
	{
		dir = "LZ_Conteo";
		name = "LZ Conteo";
		author = "Latinos Z";
		type = "mod";
		dependencies[] = {"World", "Mission"};
		class defs
		{
			class worldScriptModule
			{
				value = "";
				files[] = {"LZ_Conteo/scripts/4_World"};
			};
			class missionScriptModule
			{
				value = "";
				files[] = {"LZ_Conteo/scripts/5_Mission"};
			};
		};
	};
};
