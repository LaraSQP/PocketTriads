// ============================================================
// Saved settings, export and import
// ============================================================

// localStorage keeps text in this browser, even after it is closed
// The name is specific because all your GitHub Pages sites share one storage
const STORAGE_KEY = 'pocket-triads';

// True when there is something that the last export does not have
let isChanged = false;

// Everything worth keeping, apart from the progressions
function CurrentSettings()
{
	return {
		view, rootNote, thirdSize, showShapeLines, shapeStart,
		useFlats: noteNames === FLAT_NAMES,
		stringCount, pinnedPitch, bpm, pattern, isLooping,
		isSounding, noteVolume, drumVolume, progressionStart,
	};
}

function SaveSettings()
{
	const data = { ...CurrentSettings(), progressionText, savedProgressions, currentIndex, isChanged, seenPresets };

	// Storage can be blocked by browser privacy settings, the page still works without it
	try
	{
		localStorage.setItem( STORAGE_KEY, JSON.stringify( data ) );
	}
	catch { }
}

// Takes settings from storage or from a file, anything missing or odd is ignored
function ApplySettings( data )
{
	const IsWhole = ( value, lowest, highest ) => ( Number.isInteger( value ) === true ) && ( value >= lowest ) && ( value <= highest );

	if( [ 'triads', 'chords', 'notes', 'pitches' ].includes( data.view ) === true )
	{
		view = data.view;
	}

	if( IsWhole( data.rootNote, 0, 11 ) === true )
	{
		rootNote = data.rootNote;
	}

	if( ( data.thirdSize === MAJOR_THIRD ) || ( data.thirdSize === MINOR_THIRD ) )
	{
		thirdSize = data.thirdSize;
	}

	if( typeof data.showShapeLines === 'boolean' )
	{
		showShapeLines = data.showShapeLines;
	}

	if( typeof data.useFlats === 'boolean' )
	{
		noteNames = ( data.useFlats === true ) ? FLAT_NAMES : SHARP_NAMES;
	}

	if( IsWhole( data.stringCount, 0, 4 ) === true )
	{
		stringCount = data.stringCount;
	}

	if( ( data.pinnedPitch === null ) || ( IsWhole( data.pinnedPitch, 0, 127 ) === true ) )
	{
		pinnedPitch = data.pinnedPitch;
	}

	if( IsWhole( data.bpm, MIN_BPM, MAX_BPM ) === true )
	{
		bpm = data.bpm;
	}

	if( typeof data.isLooping === 'boolean' )
	{
		isLooping = data.isLooping;
	}

	if( typeof data.isSounding === 'boolean' )
	{
		isSounding = data.isSounding;
	}

	if( IsWhole( data.noteVolume, 0, 100 ) === true )
	{
		noteVolume = data.noteVolume;
	}

	if( IsWhole( data.drumVolume, 0, 100 ) === true )
	{
		drumVolume = data.drumVolume;
	}

	if( ( Array.isArray( data.pattern ) === true ) && ( data.pattern.length === DRUM_NAMES.length ) &&
		( data.pattern.every( row => ( Array.isArray( row ) === true ) && ( row.length === STEPS ) ) === true ) )
	{
		pattern = data.pattern.map( row => row.map( Boolean ) );
	}

	const first = data.progressionStart;

	if( ( first !== undefined ) && ( first !== null ) && ( IsWhole( first.string, 0, 3 ) === true ) && ( IsWhole( first.fret, 0, LAST_FRET ) === true ) )
	{
		progressionStart = { string: first.string, fret: first.fret };
	}

	// The shape must start on the selected root
	const start   = data.shapeStart;
	const isValid = ( start !== undefined ) && ( start !== null )
		&& ( IsWhole( start.string, 0, 3 ) === true )
		&& ( IsWhole( start.fret, 0, LAST_FRET ) === true )
		&& ( NoteAt( start.string, start.fret ) === rootNote );

	shapeStart = ( isValid === true ) ? { string: start.string, fret: start.fret } : LowestShapeStart();
}

// Keeps only the entries that really are progressions
function CleanProgressions( list )
{
	if( Array.isArray( list ) === false )
	{
		return [];
	}

	return list
		.filter( item => ( item !== null ) && ( item !== undefined ) && ( typeof item.name === 'string' ) && ( item.name !== '' ) && ( typeof item.text === 'string' ) )
		.map( item => ( { name: item.name.slice( 0, 60 ), text: item.text.slice( 0, 500 ) } ) );
}

function LoadSettings()
{
	let saved = null;
	try
	{
		saved = JSON.parse( localStorage.getItem( STORAGE_KEY ) );
	}
	catch { }

	// Nothing saved yet, which is normal on the first visit
	if( saved === null )
	{
		return;
	}

	ApplySettings( saved );

	savedProgressions = CleanProgressions( saved.savedProgressions );
	progressionText   = ( typeof saved.progressionText === 'string' ) ? saved.progressionText : '';
	currentIndex      = ( savedProgressions[ saved.currentIndex ] !== undefined ) ? saved.currentIndex         : -1;
	isChanged         = saved.isChanged === true;
	seenPresets       = ( Array.isArray( saved.seenPresets ) === true ) ? saved.seenPresets : [];
}

// ---------- Export and import ----------

// Called after anything that is worth a new backup
function MarkChanged()
{
	isChanged = true;
	ShowExportButton();
	SaveSettings();
}

// The tooltip says whether there is anything new to back up
function ShowExportButton()
{
	const button = document.getElementById( 'export-button' );

	button.title = ( isChanged === true )
		? 'Save a backup file with your progressions and settings'
		: 'No changes since last export';
}

// Offers the browser a file to download, built here from the current data
async function ExportBackup()
{
	const practice       = LoadPractice();
	let isPracticeWanted = false;

	if( Object.keys( practice ).length > 0 )
	{
		const items  = [ { label: 'Include practice time', note: '', isChecked: true } ];
		const ticked = await ChooseFromList( 'Export backup', 'Export', items );

		// Cancel gives nothing back, an unticked box gives an empty list
		if( ticked === null )
		{
			return;
		}

		isPracticeWanted = ( ticked.length > 0 );
	}

	const data = {
		app          : STORAGE_KEY,
		version      : GetVersion(),
		progressions : [ ...savedProgressions ].sort( CompareNames ),
		settings     : CurrentSettings(),
	};

	if( isPracticeWanted === true )
	{
		data.practice = practice;
	}

	DownloadFile( data, `${STORAGE_KEY}-${Timestamp()}.json` );

	isChanged = false;

	ShowExportButton();
	SaveSettings();
}

// Adds the progressions from a backup, then offers to restore the other settings
async function ImportBackup( file )
{
	let data = null;

	try
	{
		data = JSON.parse( await file.text() );
	}
	catch { }

	if( data?.app !== STORAGE_KEY )
	{
		alert( 'That file is not a Pocket Triads backup' );
		return;
	}

	if( isPlaying === true )
	{
		TogglePlay();
	}

	const added = await AddProgressions( CleanProgressions( data.progressions ) );

	let summary = AddedSummary( added );

	if( data.practice !== undefined )
	{
		summary += `\n\n${MergePractice( data.practice )}`;
	}

	const restore = ( data.settings !== undefined ) && ( data.settings !== null ) &&
		( confirm( `${summary}\n\nAlso restore the drum beat, tempo and view settings from this file?` ) === true );

	if( restore === true )
	{
		ApplySettings( data.settings );
		ShowPattern();
		SetBpm( bpm );
		ShowLoopButton();
		ShowSoundButton();
		ApplyVolumes();
	}
	else if( ( data.settings === undefined ) || ( data.settings === null ) )
	{
		alert( summary );
	}

	DrawNeck();
	RenderChordBoxes();    // Roman numerals depend on the key, which may be new
	RenderProgressionList();

	if( ( added.length > 0 ) || ( restore === true ) )
	{
		MarkChanged();
	}
}

function ConnectBackupControls()
{
	const picker = document.getElementById( 'import-file' );

	OnClick( 'export-button', ExportBackup );
	OnClick( 'import-button', () => picker.click() );

	picker.addEventListener( 'change', () =>
	{
		if( picker.files[ 0 ] !== undefined )
		{
			ImportBackup( picker.files[ 0 ] );
		}
		picker.value = '';    // so the same file can be chosen again
	} );
}
